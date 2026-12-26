use std::ptr::NonNull;

use block2::RcBlock;
use objc2_app_kit::{NSWorkspace, NSWorkspaceSessionDidBecomeActiveNotification};
use objc2_foundation::NSNotification;
use tauri::{
    image::Image,
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    ActivationPolicy, AppHandle, Manager,
};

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
        }
    }
}

fn observe_unlock(app: AppHandle) {
    let center = NSWorkspace::sharedWorkspace().notificationCenter();
    let block = RcBlock::new(move |_notification: NonNull<NSNotification>| {
        show_card_on_unlock(&app);
    });
    let name = unsafe { NSWorkspaceSessionDidBecomeActiveNotification };
    unsafe {
        center.addObserverForName_object_queue_usingBlock(Some(name), None, None, &block);
    }
}

fn main() {
    tauri::Builder::default()
        .setup(|app| {
            app.set_activation_policy(ActivationPolicy::Accessory);

            let quit = MenuItem::with_id(app, "quit", "退出", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&quit])?;

            TrayIconBuilder::with_id("tray")
                .icon_templated(Image::from_bytes(include_bytes!("../icons/tray.png"))?)
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| {
                    if event.id() == "quit" {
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

            observe_unlock(app.handle().clone());

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("failed to run 过雨");
}
