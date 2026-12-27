use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;

use objc2::rc::Retained;
use objc2::{define_class, msg_send, sel, AnyThread, DefinedClass};
use objc2_app_kit::{NSEvent, NSScreen, NSWindow};
use objc2_foundation::{
    ns_string, MainThreadMarker, NSDistributedNotificationCenter, NSNotification,
    NSNotificationSuspensionBehavior, NSObject, NSObjectProtocol, NSPoint, NSString, NSUserDefaults,
};
use tauri::{
    image::Image,
    menu::{CheckMenuItem, Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    ActivationPolicy, AppHandle, Emitter, Manager, WebviewWindow,
};

const DEFAULTS_SUITE_ENV: &str = "GUOYU_DEFAULTS_SUITE";

/// 应用偏好存储：默认 NSUserDefaults 标准域；测试可通过环境变量
/// GUOYU_DEFAULTS_SUITE 指定独立的 suite 域，避免改动真实用户设置。
fn preference_defaults_for_suite(suite: Option<&str>) -> Retained<NSUserDefaults> {
    if let Some(name) = suite {
        let trimmed = name.trim();
        if !trimmed.is_empty() {
            let suite_name = NSString::from_str(trimmed);
            if let Some(defaults) = NSUserDefaults::initWithSuiteName(NSUserDefaults::alloc(), Some(&suite_name)) {
                return defaults;
            }
        }
    }
    NSUserDefaults::standardUserDefaults()
}

fn preference_defaults() -> Retained<NSUserDefaults> {
    let suite = std::env::var(DEFAULTS_SUITE_ENV).ok();
    preference_defaults_for_suite(suite.as_deref())
}

/// 菜单项「默认显示诗词背景」的持久化偏好（默认为关）。
fn show_background_by_default() -> bool {
    preference_defaults().boolForKey(ns_string!("showBackgroundByDefault"))
}

fn set_show_background_by_default(value: bool) {
    let defaults = preference_defaults();
    defaults.setBool_forKey(value, ns_string!("showBackgroundByDefault"));
    let _ = defaults.synchronize();
}

/// 前端启动时读取「默认显示诗词背景」偏好。
#[tauri::command]
fn show_background_default() -> bool {
    show_background_by_default()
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

/// 当前鼠标所在屏幕的可见区域（已排除菜单栏和程序坞）。
fn visible_frame_for_cursor(mtm: MainThreadMarker) -> Option<ScreenRect> {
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
    visibles.get(index).copied()
}

fn position_card_bottom_right(window: &WebviewWindow) {
    let Some(mtm) = MainThreadMarker::new() else {
        return;
    };
    let Some(visible) = visible_frame_for_cursor(mtm) else {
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
const MIN_CARD_HEIGHT: f64 = 200.0;

/// 卡片高度限制在屏幕可见区域内：上下各留 24pt 边距，最小 200pt。
fn clamp_card_height(desired: f64, visible_height: f64) -> f64 {
    let max_height = (visible_height - 2.0 * CARD_MARGIN).max(MIN_CARD_HEIGHT);
    desired.clamp(MIN_CARD_HEIGHT, max_height)
}

/// 按当前诗卡内容需要的高度设置卡片（宽固定 360 逻辑点），并在鼠标所在屏幕
/// 可见范围内限制高度；若卡片已显示，改尺寸后重新锚定到右下角 24pt。
/// 返回实际使用的高度（逻辑点），供前端判断正文是否需要滚动。
#[tauri::command]
async fn fit_card_height(app: AppHandle, height: f64) -> Result<f64, String> {
    let (tx, rx) = std::sync::mpsc::channel();
    let handle = app.clone();
    app.run_on_main_thread(move || {
        let actual = MainThreadMarker::new()
            .and_then(visible_frame_for_cursor)
            .map(|visible| clamp_card_height(height, visible.height))
            .unwrap_or(height.max(MIN_CARD_HEIGHT));
        if let Some(window) = handle.get_webview_window("card") {
            let _ = window.set_size(tauri::LogicalSize::new(CARD_WIDTH, actual));
            if window.is_visible().unwrap_or(false) {
                position_card_bottom_right(&window);
            }
        }
        let _ = tx.send(actual);
    })
    .map_err(|error| error.to_string())?;
    rx.recv().map_err(|error| error.to_string())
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
    unsafe {
        center.addObserver_selector_name_object_suspensionBehavior(
            &observer,
            sel!(screenIsUnlocked:),
            Some(name),
            None,
            NSNotificationSuspensionBehavior::DeliverImmediately,
        );
    }
    // 通知中心不持有观察者，注册后让它一直存活到进程结束。
    std::mem::forget(observer);
}

fn main() {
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
            let default_background = CheckMenuItem::with_id(
                app,
                "show_background_by_default",
                "默认显示诗词背景",
                true,
                show_background_by_default(),
                None::<&str>,
            )?;
            let quit = MenuItem::with_id(app, "quit", "退出", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&pause, &default_background, &quit])?;

            let pause_in_menu = pause.clone();
            let paused_in_menu = Arc::clone(&paused);
            let default_background_in_menu = default_background.clone();

            TrayIconBuilder::with_id("tray")
                .icon_templated(Image::from_bytes(include_bytes!("../icons/tray.png"))?)
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(move |app, event| {
                    if event.id() == "pause_auto_show" {
                        let checked = pause_in_menu.is_checked().unwrap_or(false);
                        paused_in_menu.store(checked, Ordering::SeqCst);
                    } else if event.id() == "show_background_by_default" {
                        let checked = default_background_in_menu.is_checked().unwrap_or(false);
                        set_show_background_by_default(checked);
                        let _ = app.emit("background-default-changed", checked);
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
            show_background_default,
            fit_card_height,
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
    fn 卡片高度按内容量限制在可见范围内() {
        // 常见屏幕（可见高度 1040）：内容所需高度直接采用
        assert_eq!(clamp_card_height(380.0, 1040.0), 380.0);
        assert_eq!(clamp_card_height(752.0, 1040.0), 752.0);
        // 超过可见范围时截到 1040 - 24*2 = 992
        assert_eq!(clamp_card_height(1200.0, 1040.0), 992.0);
        // 小屏可用高度 800：上限 752
        assert_eq!(clamp_card_height(700.0, 800.0), 700.0);
        assert_eq!(clamp_card_height(900.0, 800.0), 752.0);
        // 很小的可见区域也不会小于最小高度上限
        assert_eq!(clamp_card_height(900.0, 300.0), 252.0);
        assert_eq!(clamp_card_height(100.0, 800.0), 200.0);
    }

    #[test]
    fn 背景默认显示偏好按独立测试域读写并可清理() {
        let suite = format!("guoyu-unit-test-{}", std::process::id());
        let suite_name = NSString::from_str(&suite);
        let defaults = preference_defaults_for_suite(Some(&suite));
        let key = ns_string!("showBackgroundByDefault");
        defaults.removePersistentDomainForName(&suite_name);
        let _ = defaults.synchronize();
        assert!(!defaults.boolForKey(key));

        defaults.setBool_forKey(true, key);
        let _ = defaults.synchronize();
        assert!(defaults.boolForKey(key));
        // 新的实例读取同一测试域仍是 true（跨重启语义）
        {
            let reopened = preference_defaults_for_suite(Some(&suite));
            assert!(reopened.boolForKey(key));
            reopened.removePersistentDomainForName(&suite_name);
            let _ = reopened.synchronize();
        }
        // 等 cfprefsd 落盘后再确认清理，并把测试 suite 的空 plist 文件删掉，不触碰真实用户偏好
        std::thread::sleep(std::time::Duration::from_millis(120));
        if let Ok(home) = std::env::var("HOME") {
            let path = format!("{home}/Library/Preferences/{suite}.plist");
            let _ = std::fs::remove_file(path);
        }
        {
            let cleaned = preference_defaults_for_suite(Some(&suite));
            assert!(!cleaned.boolForKey(key));
            cleaned.removePersistentDomainForName(&suite_name);
            let _ = cleaned.synchronize();
        }
        std::thread::sleep(std::time::Duration::from_millis(120));
        if let Ok(home) = std::env::var("HOME") {
            let path = format!("{home}/Library/Preferences/{suite}.plist");
            let _ = std::fs::remove_file(path);
        }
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
