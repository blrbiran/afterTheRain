use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;

use objc2::rc::Retained;
use objc2::{define_class, msg_send, sel, AnyThread, DefinedClass};
use objc2_foundation::{
    ns_string, NSDistributedNotificationCenter, NSNotification, NSNotificationSuspensionBehavior,
    NSObject, NSObjectProtocol, NSUserDefaults,
};
use tauri::{
    image::Image,
    menu::{CheckMenuItem, Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    ActivationPolicy, AppHandle, Manager,
};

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

fn toggle_card(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("card") {
        if window.is_visible().unwrap_or(false) {
            let _ = window.hide();
        } else {
            let _ = window.show();
            let _ = window.set_focus();
        }
    }
}

/// 解锁后显示卡片；卡片已经显示时不重新显示。
fn show_card_on_unlock(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("card") {
        if !window.is_visible().unwrap_or(false) {
            let _ = window.show();
            let _ = window.set_focus();
        }
    }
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
    tauri::Builder::default()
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
            let quit = MenuItem::with_id(app, "quit", "退出", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&pause, &quit])?;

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
        .invoke_handler(tauri::generate_handler![system_language])
        .run(tauri::generate_context!())
        .expect("failed to run 过雨");
}
