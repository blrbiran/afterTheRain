use std::fs::{File, OpenOptions};
use std::os::unix::fs::OpenOptionsExt;
use std::os::unix::io::AsRawFd;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;

use objc2::rc::Retained;
use objc2::{define_class, msg_send, sel, AnyThread, DefinedClass};
use objc2_app_kit::{NSApplication, NSEvent, NSScreen, NSWindow};
use objc2_foundation::{
    ns_string, MainThreadMarker, NSDistributedNotificationCenter, NSNotification,
    NSNotificationSuspensionBehavior, NSObject, NSObjectProtocol, NSPoint, NSUserDefaults,
};
use tauri::{
    image::Image,
    menu::{CheckMenuItem, Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    ActivationPolicy, AppHandle, Emitter, Manager, WebviewWindow,
};

const LOCK_EX: i32 = 2;
const LOCK_NB: i32 = 4;

const CS_DARWIN_USER_TEMP_DIR: i32 = 65537;

extern "C" {
    fn flock(fd: i32, operation: i32) -> i32;
    fn getuid() -> u32;
    fn confstr(name: i32, buf: *mut i8, len: usize) -> usize;
}

/// 右键菜单里的只读版本项文字，版本号来自 Tauri 打包信息（与 Info.plist 同源）。
fn version_menu_label(version: &str) -> String {
    format!("版本 {version}")
}

/// 同一正式应用身份在同一登录用户下共用一个实例锁；旧版本不参与这把锁。
fn instance_lock_file_name(uid: u32) -> String {
    format!("guoyu-app.guoyu.mac-{uid}.lock")
}

/// macOS 按用户分配的临时目录，不随 shell 的 TMPDIR 环境变量漂移。
fn user_temp_dir() -> Option<PathBuf> {
    let mut buffer = vec![0u8; 1024];
    let needed = unsafe {
        confstr(
            CS_DARWIN_USER_TEMP_DIR,
            buffer.as_mut_ptr() as *mut i8,
            buffer.len(),
        )
    };
    if needed == 0 || needed > buffer.len() {
        return None;
    }
    buffer.truncate(needed.saturating_sub(1));
    String::from_utf8(buffer).ok().map(PathBuf::from)
}

fn instance_lock_path() -> PathBuf {
    let uid = unsafe { getuid() };
    let directory = user_temp_dir().unwrap_or_else(|| PathBuf::from("/tmp"));
    directory.join(instance_lock_file_name(uid))
}

enum InstanceLock {
    Acquired(File),
    Held,
    Unavailable,
}

/// 用 POSIX `flock` 做非阻塞互斥。进程退出或崩溃时内核自动释放锁，
/// 锁文件本身留在临时目录也不会造成无法启动的陈旧状态。
fn try_acquire_instance_lock() -> InstanceLock {
    let path = instance_lock_path();
    let file = match OpenOptions::new()
        .create(true)
        .read(true)
        .write(true)
        .mode(0o600)
        .open(path)
    {
        Ok(file) => file,
        Err(_) => return InstanceLock::Unavailable,
    };
    let acquired = unsafe { flock(file.as_raw_fd(), LOCK_EX | LOCK_NB) } == 0;
    if acquired {
        InstanceLock::Acquired(file)
    } else {
        InstanceLock::Held
    }
}

/// 已有实例持有锁时，通过系统分布式通知请它显示或聚焦卡片，然后本进程安静退出。
fn notify_existing_instance() {
    let center = NSDistributedNotificationCenter::defaultCenter();
    let name = ns_string!("app.guoyu.mac.show-card");
    unsafe {
        center.postNotificationName_object_userInfo_deliverImmediately(name, None, None, true);
    }
}

/// 用户在 macOS 里排第一的首选语言（如 zh-Hans-CN、ja-JP、en-US）。
#[tauri::command]
fn system_language() -> String {
    let defaults = NSUserDefaults::standardUserDefaults();
    if let Some(languages) = defaults.stringArrayForKey(ns_string!("AppleLanguages")) {
        if let Some(first) = languages.firstObject() {
            return first.to_string();
        }
    }
    if let Some(language) = defaults.stringForKey(ns_string!("AppleLanguages")) {
        return language.to_string();
    }
    String::new()
}

const CARD_MARGIN: f64 = 24.0;

/// Cocoa 屏幕坐标（点，左下角原点）下的矩形。
#[derive(Clone, Copy, Debug, PartialEq)]
struct ScreenRect {
    x: f64,
    y: f64,
    width: f64,
    height: f64,
}

impl ScreenRect {
    /// 与 AppKit `NSMouseInRect(point, frame, false)` 一致：包含左/上边界，不包含右/下边界。
    fn contains(&self, x: f64, y: f64) -> bool {
        x >= self.x && x < self.x + self.width && y > self.y && y <= self.y + self.height
    }
}

fn screen_index_for_point(frames: &[ScreenRect], x: f64, y: f64) -> Option<usize> {
    frames.iter().position(|frame| frame.contains(x, y))
}

/// 可见区域（已排除菜单栏和程序坞）右下角，距右边和下边各 24pt。
fn bottom_right_origin(visible: ScreenRect, window_width: f64) -> (f64, f64) {
    (
        visible.x + visible.width - window_width - CARD_MARGIN,
        visible.y + CARD_MARGIN,
    )
}

fn position_card_bottom_right(window: &WebviewWindow) {
    let Some(mtm) = MainThreadMarker::new() else {
        return;
    };
    let cursor = NSEvent::mouseLocation();
    let screens = NSScreen::screens(mtm);

    let mut frames = Vec::new();
    let mut visibles = Vec::new();
    for screen in screens.iter() {
        let frame = screen.frame();
        frames.push(ScreenRect {
            x: frame.origin.x,
            y: frame.origin.y,
            width: frame.size.width,
            height: frame.size.height,
        });
        let visible = screen.visibleFrame();
        visibles.push(ScreenRect {
            x: visible.origin.x,
            y: visible.origin.y,
            width: visible.size.width,
            height: visible.size.height,
        });
    }

    let index = screen_index_for_point(&frames, cursor.x, cursor.y).unwrap_or(0);
    let Some(visible) = visibles.get(index).copied() else {
        return;
    };

    let Ok(ns_window) = window.ns_window() else {
        return;
    };
    let ns_window = unsafe { &*(ns_window as *const NSWindow) };
    let frame = ns_window.frame();
    let (x, y) = bottom_right_origin(visible, frame.size.width);
    ns_window.setFrameOrigin(NSPoint::new(x, y));
}

/// 先按窗口当前尺寸定位，再显示并取焦点。
fn position_and_show(window: &WebviewWindow) {
    position_card_bottom_right(window);
    let _ = window.show();
    let _ = window.set_focus();
}

static FRONTEND_READY: AtomicBool = AtomicBool::new(false);
static SHOW_PENDING: AtomicBool = AtomicBool::new(false);

const CARD_WIDTH: f64 = 360.0;

/// 按语言设定卡片固定高度（启动时由前端调用一次）；宽度固定 360。
#[tauri::command]
fn set_card_height(app: AppHandle, height: f64) {
    let handle = app.clone();
    let _ = app.run_on_main_thread(move || {
        if let Some(window) = handle.get_webview_window("card") {
            let _ = window.set_size(tauri::LogicalSize::new(CARD_WIDTH, height));
        }
    });
}

/// 前端已经加载完并注册好 prepare-show 监听。
#[tauri::command]
fn frontend_ready() {
    FRONTEND_READY.store(true, Ordering::SeqCst);
}

/// 前端已经抽好新的一组诗、加载好背景图：在主线程上定位并显示卡片。
#[tauri::command]
fn card_ready(app: AppHandle) {
    SHOW_PENDING.store(false, Ordering::SeqCst);
    let handle = app.clone();
    let _ = app.run_on_main_thread(move || {
        if let Some(window) = handle.get_webview_window("card") {
            if !window.is_visible().unwrap_or(false) {
                position_and_show(&window);
            }
        }
    });
}

/// 在主线程上请求显示卡片：先让前端抽新的一组诗并加载配图（prepare-show），
/// 前端准备好后回调 card_ready 再定位显示；已显示时不重复弹。
fn reveal_card(app: &AppHandle) {
    let handle = app.clone();
    let _ = app.run_on_main_thread(move || {
        let Some(window) = handle.get_webview_window("card") else {
            return;
        };
        if window.is_visible().unwrap_or(false) {
            return;
        }
        if SHOW_PENDING.swap(true, Ordering::SeqCst) {
            return;
        }
        if FRONTEND_READY.load(Ordering::SeqCst) && window.emit("prepare-show", ()).is_ok() {
            return;
        }
        SHOW_PENDING.store(false, Ordering::SeqCst);
        position_and_show(&window);
    });
}

fn toggle_card(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("card") {
        if window.is_visible().unwrap_or(false) {
            let _ = window.hide();
        } else {
            reveal_card(app);
        }
    }
}

/// 解锁后显示卡片；卡片已经显示时不重新显示。
fn show_card_on_unlock(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("card") {
        if !window.is_visible().unwrap_or(false) {
            reveal_card(app);
        }
    }
}

/// 应用运行时被再次打开：显示并取焦点；已显示时不收起、不重绘，只保证键盘可用。
/// LaunchServices 会把再次打开的 accessory 应用提升为前台，这里改回无 Dock 图标的 Accessory。
fn show_card_on_reopen(app: &AppHandle) {
    let handle = app.clone();
    let _ = app.run_on_main_thread(move || {
        let _ = handle.set_activation_policy(ActivationPolicy::Accessory);
        if let Some(mtm) = MainThreadMarker::new() {
            #[allow(deprecated)]
            NSApplication::sharedApplication(mtm).activateIgnoringOtherApps(true);
        }
        if let Some(window) = handle.get_webview_window("card") {
            if window.is_visible().unwrap_or(false) {
                let _ = window.set_focus();
            } else {
                reveal_card(&handle);
            }
        }
    });
}

struct UnlockObserverIvars {
    app: AppHandle,
    paused: Arc<AtomicBool>,
}

define_class!(
    // SAFETY: `NSObject` 没有子类化要求，`UnlockObserver` 也没有实现 `Drop`。
    #[unsafe(super = NSObject)]
    #[ivars = UnlockObserverIvars]
    struct UnlockObserver;

    // SAFETY: `NSObjectProtocol` 没有安全要求。
    unsafe impl NSObjectProtocol for UnlockObserver {}

    impl UnlockObserver {
        // SAFETY: 选择器与参数签名和通知中心发送的通知一致。
        #[unsafe(method(screenIsUnlocked:))]
        fn screen_is_unlocked(&self, _notification: &NSNotification) {
            let ivars = self.ivars();
            if !ivars.paused.load(Ordering::SeqCst) {
                show_card_on_unlock(&ivars.app);
            }
        }

        // SAFETY: 选择器与参数签名和通知中心发送的通知一致。
        #[unsafe(method(showCardRequested:))]
        fn show_card_requested(&self, _notification: &NSNotification) {
            show_card_on_reopen(&self.ivars().app);
        }
    }
);

impl UnlockObserver {
    fn new(app: AppHandle, paused: Arc<AtomicBool>) -> Retained<Self> {
        let this = Self::alloc().set_ivars(UnlockObserverIvars { app, paused });
        // SAFETY: `NSObject` 的 `init` 签名正确。
        unsafe { msg_send![super(this), init] }
    }
}

fn observe_unlock(app: AppHandle, paused: Arc<AtomicBool>) {
    let center = NSDistributedNotificationCenter::defaultCenter();
    let observer = UnlockObserver::new(app, paused);
    let name = ns_string!("com.apple.screenIsUnlocked");
    let reopen_name = ns_string!("app.guoyu.mac.show-card");
    unsafe {
        center.addObserver_selector_name_object_suspensionBehavior(
            &observer,
            sel!(screenIsUnlocked:),
            Some(name),
            None,
            NSNotificationSuspensionBehavior::DeliverImmediately,
        );
        center.addObserver_selector_name_object_suspensionBehavior(
            &observer,
            sel!(showCardRequested:),
            Some(reopen_name),
            None,
            NSNotificationSuspensionBehavior::DeliverImmediately,
        );
    }
    // 通知中心不持有观察者，注册后让它一直存活到进程结束。
    std::mem::forget(observer);
}

fn main() {
    // 先占实例锁再创建 Tauri 应用；拿不到锁说明同一身份的实例已在运行。
    let _instance_lock = match try_acquire_instance_lock() {
        InstanceLock::Acquired(file) => Some(file),
        InstanceLock::Held => {
            notify_existing_instance();
            return;
        }
        InstanceLock::Unavailable => None,
    };

    let app = tauri::Builder::default()
        .setup(|app| {
            app.set_activation_policy(ActivationPolicy::Accessory);

            let paused = Arc::new(AtomicBool::new(false));

            let pause = CheckMenuItem::with_id(
                app,
                "pause_auto_show",
                "暂停自动弹出",
                true,
                false,
                None::<&str>,
            )?;
            let version = MenuItem::with_id(
                app,
                "version",
                version_menu_label(&app.package_info().version.to_string()),
                false,
                None::<&str>,
            )?;
            let quit = MenuItem::with_id(app, "quit", "退出", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&pause, &version, &quit])?;

            let pause_in_menu = pause.clone();
            let paused_in_menu = Arc::clone(&paused);

            TrayIconBuilder::with_id("tray")
                .icon_templated(Image::from_bytes(include_bytes!("../icons/tray.png"))?)
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(move |app, event| {
                    if event.id() == "pause_auto_show" {
                        let checked = pause_in_menu.is_checked().unwrap_or(false);
                        paused_in_menu.store(checked, Ordering::SeqCst);
                    } else if event.id() == "quit" {
                        app.exit(0);
                    }
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        toggle_card(tray.app_handle());
                    }
                })
                .build(app)?;

            observe_unlock(app.handle().clone(), Arc::clone(&paused));

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            system_language,
            set_card_height,
            frontend_ready,
            card_ready
        ])
        .build(tauri::generate_context!())
        .expect("failed to build 过雨");

    app.run(|app_handle, event| {
        if let tauri::RunEvent::Reopen { .. } = event {
            show_card_on_reopen(app_handle);
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn 版本菜单文案() {
        assert_eq!(version_menu_label("0.5.0"), "版本 0.5.0");
    }

    #[test]
    fn 实例锁文件名按用户隔离() {
        assert_eq!(
            instance_lock_file_name(501),
            "guoyu-app.guoyu.mac-501.lock"
        );
        assert_eq!(
            instance_lock_file_name(502),
            "guoyu-app.guoyu.mac-502.lock"
        );
    }

    #[test]
    fn 可见区域右下角留出边距() {
        let visible = ScreenRect {
            x: 0.0,
            y: 0.0,
            width: 1440.0,
            height: 875.0,
        };
        assert_eq!(bottom_right_origin(visible, 300.0), (1116.0, 24.0));
    }

    #[test]
    fn 程序坞在底部时可用区域已排除它() {
        // 主屏 1440x900，菜单栏 37pt，底部程序坞 81pt，visibleFrame 为 (0, 81, 1440, 782)。
        let visible = ScreenRect {
            x: 0.0,
            y: 81.0,
            width: 1440.0,
            height: 782.0,
        };
        assert_eq!(bottom_right_origin(visible, 300.0), (1116.0, 105.0));
    }

    #[test]
    fn 按鼠标所在屏幕选择并支持负坐标副屏() {
        let frames = [
            ScreenRect {
                x: 0.0,
                y: 0.0,
                width: 1440.0,
                height: 900.0,
            },
            ScreenRect {
                x: -1920.0,
                y: -200.0,
                width: 1920.0,
                height: 1080.0,
            },
        ];
        assert_eq!(screen_index_for_point(&frames, 100.0, 100.0), Some(0));
        assert_eq!(screen_index_for_point(&frames, -1800.0, 0.0), Some(1));
        assert_eq!(screen_index_for_point(&frames, -1800.0, -100.0), Some(1));
        assert_eq!(screen_index_for_point(&frames, 2000.0, 0.0), None);

        let visible = ScreenRect {
            x: -1920.0,
            y: -200.0,
            width: 1920.0,
            height: 1055.0,
        };
        assert_eq!(bottom_right_origin(visible, 300.0), (-324.0, -176.0));
    }

    #[test]
    fn 不同缩放比例的屏幕都用点计算因此窗口尺寸一致() {
        // 2x 主屏（1440x900 点）与 1x 副屏（1920x1080 点）只差可见区域尺寸。
        let visible_scaled = ScreenRect {
            x: 0.0,
            y: 0.0,
            width: 1440.0,
            height: 875.0,
        };
        let visible_normal = ScreenRect {
            x: 1440.0,
            y: 0.0,
            width: 1920.0,
            height: 1055.0,
        };
        assert_eq!(
            bottom_right_origin(visible_scaled, 300.0),
            (1116.0, 24.0)
        );
        assert_eq!(
            bottom_right_origin(visible_normal, 300.0),
            (3036.0, 24.0)
        );
    }

    #[test]
    fn 鼠标在副屏最上沿时选中副屏() {
        let frames = [
            ScreenRect {
                x: 0.0,
                y: 0.0,
                width: 1800.0,
                height: 1169.0,
            },
            ScreenRect {
                x: 1800.0,
                y: 454.0,
                width: 3440.0,
                height: 1440.0,
            },
        ];
        // 副屏最上沿 y = 454 + 1440 = 1894。
        assert_eq!(screen_index_for_point(&frames, 3000.0, 1894.0), Some(1));
        assert_eq!(screen_index_for_point(&frames, 3000.0, 1895.0), None);
    }

    #[test]
    fn 上下相邻屏幕交界处只选中一块且选对() {
        // Cocoa 非翻转坐标：下方屏 A（y 0..900）与上方屏 B（y 900..1800）。
        // 交界 y = 900 是 A 的上边界（算在内），是 B 的下边界（不算在内）。
        let frames = [
            ScreenRect {
                x: 0.0,
                y: 0.0,
                width: 1440.0,
                height: 900.0,
            },
            ScreenRect {
                x: 0.0,
                y: 900.0,
                width: 1440.0,
                height: 900.0,
            },
        ];
        let matched: Vec<usize> = frames
            .iter()
            .enumerate()
            .filter(|(_, frame)| frame.contains(400.0, 900.0))
            .map(|(index, _)| index)
            .collect();
        assert_eq!(matched, vec![0]);
        assert_eq!(screen_index_for_point(&frames, 400.0, 900.0), Some(0));
        assert_eq!(screen_index_for_point(&frames, 400.0, 899.5), Some(0));
        assert_eq!(screen_index_for_point(&frames, 400.0, 900.5), Some(1));
        assert_eq!(screen_index_for_point(&frames, 400.0, 1800.0), Some(1));
        assert_eq!(screen_index_for_point(&frames, 400.0, 1801.0), None);
    }
}
