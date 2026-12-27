use std::fs::{File, OpenOptions};
use std::os::unix::fs::OpenOptionsExt;
use std::os::unix::io::AsRawFd;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant};

use objc2::rc::Retained;
use objc2::{define_class, msg_send, sel, AnyThread, DefinedClass};
use objc2_app_kit::{NSApplication, NSEvent, NSScreen, NSWindow};
use objc2_foundation::{
    ns_string, MainThreadMarker, NSDistributedNotificationCenter, NSLocale, NSNotification,
    NSNotificationSuspensionBehavior, NSObject, NSObjectProtocol, NSPoint, NSString, NSUserDefaults,
};
use tauri::{
    image::Image,
    menu::{CheckMenuItem, Menu, MenuItem, Submenu},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    ActivationPolicy, AppHandle, Emitter, Manager, WebviewWindow,
};

const LOCK_EX: i32 = 2;
const LOCK_NB: i32 = 4;
const LOCK_UN: i32 = 8;

const CS_DARWIN_USER_TEMP_DIR: i32 = 65537;

extern "C" {
    fn flock(fd: i32, operation: i32) -> i32;
    fn getuid() -> u32;
    fn confstr(name: i32, buf: *mut i8, len: usize) -> usize;
}

/// 状态栏菜单的界面语言：只由系统首选界面语言决定，与诗词语言手动选择无关。
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum MenuLanguage {
    Simplified,
    Traditional,
    English,
}

/// 菜单语言只由系统首选界面语言第一项决定（不读 AppleLocale/系统地区）：
/// 规范化（大小写不敏感、`-`/`_` 分隔、去空白）后语言子标签不是 `zh` → 英文；
/// 是 `zh` 时：显式脚本 `Hans` → 简体，`Hant` → 繁体；无显式脚本时仅看该标签内
/// 地区子标签 TW/HK/MO → 繁体；其余所有中文标签（zh、zh-CN、zh-SG、zh-MY 等）→ 简体。
fn menu_language_for_preferred_language(preferred: Option<&str>) -> MenuLanguage {
    let Some(value) = preferred else {
        return MenuLanguage::English;
    };
    let normalized = value.trim().to_ascii_lowercase();
    let subtags: Vec<&str> = normalized
        .split(|c: char| c == '-' || c == '_')
        .filter(|part| !part.is_empty())
        .collect();
    let Some((&language, rest)) = subtags.split_first() else {
        return MenuLanguage::English;
    };
    if language != "zh" {
        return MenuLanguage::English;
    }
    if rest.contains(&"hans") {
        return MenuLanguage::Simplified;
    }
    if rest.contains(&"hant") {
        return MenuLanguage::Traditional;
    }
    if rest.iter().any(|part| matches!(*part, "tw" | "hk" | "mo")) {
        return MenuLanguage::Traditional;
    }
    MenuLanguage::Simplified
}

fn system_preferred_language() -> Option<String> {
    let languages = NSLocale::preferredLanguages();
    languages.firstObject().map(|value| value.to_string())
}

fn menu_language() -> MenuLanguage {
    menu_language_for_preferred_language(system_preferred_language().as_deref())
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
struct MenuLabels {
    pause_auto_show: &'static str,
    show_background_by_default: &'static str,
    poem_language: &'static str,
    follow_system_language: &'static str,
    poem_language_zh: &'static str,
    poem_language_en: &'static str,
    version_prefix: &'static str,
    quit: &'static str,
}

fn menu_labels(language: MenuLanguage) -> MenuLabels {
    match language {
        MenuLanguage::Simplified => MenuLabels {
            pause_auto_show: "暂停自动弹出",
            show_background_by_default: "默认显示诗词背景",
            poem_language: "诗词语言",
            follow_system_language: "跟随系统语言",
            poem_language_zh: "中文",
            poem_language_en: "English",
            version_prefix: "版本",
            quit: "退出",
        },
        MenuLanguage::Traditional => MenuLabels {
            pause_auto_show: "暫停自動彈出",
            show_background_by_default: "預設顯示詩詞背景",
            poem_language: "詩詞語言",
            follow_system_language: "跟隨系統語言",
            poem_language_zh: "中文",
            poem_language_en: "English",
            version_prefix: "版本",
            quit: "結束",
        },
        MenuLanguage::English => MenuLabels {
            pause_auto_show: "Pause Auto Show",
            show_background_by_default: "Show Background by Default",
            poem_language: "Poem Language",
            follow_system_language: "Follow System Language",
            poem_language_zh: "中文",
            poem_language_en: "English",
            version_prefix: "Version",
            quit: "Quit",
        },
    }
}

/// 右键菜单里的只读版本项文字，版本号来自 Tauri 打包信息（与 Info.plist 同源）。
fn version_menu_label_for(language: MenuLanguage, version: &str) -> String {
    format!("{} {version}", menu_labels(language).version_prefix)
}

/// 同一正式应用身份在同一登录用户下共用一个实例锁；旧版本不参与这把锁。
fn instance_lock_file_name(uid: u32) -> String {
    format!("guoyu-app.guoyu.mac-{uid}.lock")
}

/// 主实例完成观察者注册并进入事件循环后持有的就绪锁，供后启动实例等待。
fn instance_ready_file_name(uid: u32) -> String {
    format!("guoyu-app.guoyu.mac-{uid}.ready.lock")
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

fn instance_lock_path_for(file_name: String) -> PathBuf {
    let directory = user_temp_dir().unwrap_or_else(|| PathBuf::from("/tmp"));
    directory.join(file_name)
}

fn instance_lock_path() -> PathBuf {
    let uid = unsafe { getuid() };
    instance_lock_path_for(instance_lock_file_name(uid))
}

fn instance_ready_lock_path() -> PathBuf {
    let uid = unsafe { getuid() };
    instance_lock_path_for(instance_ready_file_name(uid))
}

#[derive(Debug)]
enum InstanceLock {
    Acquired(File),
    Held,
}

#[derive(Debug, PartialEq, Eq)]
enum FlockStatus {
    Acquired,
    Held,
    Retry,
    Failed(i32),
}

/// 只有 WouldBlock 才表示别的实例正持锁；EINTR 重试；其它错误必须显式报错，
/// 既不能误当成“已有实例”直接退出，也不能吞掉后放行第二个实例。
fn classify_flock_error(errno: i32) -> FlockStatus {
    match std::io::Error::from_raw_os_error(errno).kind() {
        std::io::ErrorKind::WouldBlock => FlockStatus::Held,
        std::io::ErrorKind::Interrupted => FlockStatus::Retry,
        _ => FlockStatus::Failed(errno),
    }
}

fn flock_fd(fd: i32) -> FlockStatus {
    loop {
        let result = unsafe { flock(fd, LOCK_EX | LOCK_NB) };
        if result == 0 {
            return FlockStatus::Acquired;
        }
        let errno = std::io::Error::last_os_error()
            .raw_os_error()
            .unwrap_or_default();
        match classify_flock_error(errno) {
            FlockStatus::Retry => continue,
            status => return status,
        }
    }
}

fn open_lock_file(path: &Path) -> Result<File, String> {
    OpenOptions::new()
        .create(true)
        .read(true)
        .write(true)
        .mode(0o600)
        .open(path)
        .map_err(|error| format!("无法打开实例锁文件：{error}"))
}

/// 用 POSIX `flock` 做非阻塞互斥。进程退出或崩溃时内核自动释放锁，
/// 锁文件本身留在临时目录也不会造成无法启动的陈旧状态。
/// 打开或加锁的非忙碌错误会返回 Err，由 main 明确报错并退出。
fn try_acquire_instance_lock_at(path: &Path) -> Result<InstanceLock, String> {
    let file = open_lock_file(path)?;
    match flock_fd(file.as_raw_fd()) {
        FlockStatus::Acquired => Ok(InstanceLock::Acquired(file)),
        FlockStatus::Held => Ok(InstanceLock::Held),
        FlockStatus::Failed(errno) => Err(format!("实例锁加锁失败（errno {errno}）")),
        FlockStatus::Retry => unreachable!("flock_fd 会内部重试 EINTR"),
    }
}

fn try_acquire_instance_lock() -> Result<InstanceLock, String> {
    try_acquire_instance_lock_at(&instance_lock_path())
}

/// 主实例在事件循环运行后取得就绪锁。短暂的 Held 只可能来自后启动实例的探测，
/// 稍等重试即可；其它错误显式返回。
fn acquire_ready_lock_at(path: &Path) -> Result<File, String> {
    let deadline = Instant::now() + Duration::from_secs(2);
    loop {
        let file = open_lock_file(path)?;
        match flock_fd(file.as_raw_fd()) {
            FlockStatus::Acquired => return Ok(file),
            FlockStatus::Held => {
                drop(file);
                if Instant::now() >= deadline {
                    return Err("实例就绪锁被长时间占用".to_string());
                }
                std::thread::sleep(Duration::from_millis(10));
            }
            FlockStatus::Failed(errno) => {
                return Err(format!("实例就绪锁加锁失败（errno {errno}）"));
            }
            FlockStatus::Retry => unreachable!("flock_fd 会内部重试 EINTR"),
        }
    }
}

/// 后启动实例等待主实例进入事件循环并持有就绪锁；看到 Held 才发送显示请求，
/// 避免通知早于主实例观察者/事件循环就绪而丢失。返回 Ok(false) 表示超时。
fn wait_for_primary_ready_at(path: &Path, timeout: Duration) -> Result<bool, String> {
    let deadline = Instant::now() + timeout;
    loop {
        let file = open_lock_file(path)?;
        match flock_fd(file.as_raw_fd()) {
            FlockStatus::Held => return Ok(true),
            FlockStatus::Acquired => {
                let _ = unsafe { flock(file.as_raw_fd(), LOCK_UN) };
                drop(file);
            }
            FlockStatus::Failed(errno) => {
                return Err(format!("实例就绪锁探测失败（errno {errno}）"));
            }
            FlockStatus::Retry => unreachable!("flock_fd 会内部重试 EINTR"),
        }
        if Instant::now() >= deadline {
            return Ok(false);
        }
        std::thread::sleep(Duration::from_millis(25));
    }
}

fn mark_instance_ready() {
    if INSTANCE_READY_MARKED.swap(true, Ordering::SeqCst) {
        return;
    }
    match acquire_ready_lock_at(&instance_ready_lock_path()) {
        Ok(file) => {
            // 就绪锁需要保持到进程结束；进程退出或崩溃时由内核释放。
            std::mem::forget(file);
        }
        Err(message) => {
            eprintln!("过雨启动失败：{message}");
            std::process::exit(1);
        }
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

/// 读取「默认显示诗词背景」偏好：键不存在（尚未设置）时默认打开（true），
/// 显式存 false 返回 false，显式 true 返回 true；读取不会改写/补写偏好。
fn show_background_by_default_in(defaults: &NSUserDefaults) -> bool {
    let key = ns_string!("showBackgroundByDefault");
    if defaults.objectForKey(key).is_some() {
        defaults.boolForKey(key)
    } else {
        true
    }
}

fn show_background_by_default() -> bool {
    show_background_by_default_in(&preference_defaults())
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

/// 按 macOS 首选语言（仅第一项）选择诗词语言：
/// 首选语言是中文相关（zh、zh-Hans、zh-Hant、zh-CN/HK/TW/MO/SG、zh-Hans-US 等 zh*）→ 中文；
/// 否则（en-US、ja-JP、fr-FR 等非中文首选）→ 英文。不按地区，不扫描次选语言。
fn language_for_preferred_language(preferred_language: Option<&str>) -> &'static str {
    match preferred_language
        .map(|tag| tag.trim().to_ascii_lowercase())
        .as_deref()
    {
        Some(tag) if tag.starts_with("zh") => "zh",
        _ => "en",
    }
}

/// 只取 AppleLanguages 列表第一项判定，次选中文不能覆盖首选英文（单测用）。
#[cfg(test)]
fn language_for_preferred_languages(preferred_languages: &[&str]) -> &'static str {
    language_for_preferred_language(preferred_languages.first().copied())
}

/// 右键菜单「诗词语言」的手动覆盖选项；缺省/无效值为跟随系统语言（Auto）。
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum PoemLanguageChoice {
    Auto,
    Zh,
    En,
}

impl PoemLanguageChoice {
    fn as_str(self) -> &'static str {
        match self {
            Self::Auto => "auto",
            Self::Zh => "zh",
            Self::En => "en",
        }
    }

    fn parse(value: Option<&str>) -> Self {
        match value.map(|v| v.trim().to_ascii_lowercase()).as_deref() {
            Some("zh") => Self::Zh,
            Some("en") => Self::En,
            _ => Self::Auto,
        }
    }
}

/// 按偏好选项与系统首选语言解析诗词语言：Auto 看首选语言（中文相关→zh，其余→en）；
/// 手动 Zh/En 覆盖系统首选。
fn resolve_poem_language(
    preferred_language: Option<&str>,
    choice: PoemLanguageChoice,
) -> &'static str {
    match choice {
        PoemLanguageChoice::Auto => language_for_preferred_language(preferred_language),
        PoemLanguageChoice::Zh => "zh",
        PoemLanguageChoice::En => "en",
    }
}

fn poem_language_choice_in(defaults: &NSUserDefaults) -> PoemLanguageChoice {
    match defaults.stringForKey(ns_string!("poemLanguage")) {
        Some(value) => PoemLanguageChoice::parse(Some(&value.to_string())),
        None => PoemLanguageChoice::Auto,
    }
}

fn poem_language_choice() -> PoemLanguageChoice {
    poem_language_choice_in(&preference_defaults())
}

fn set_poem_language_choice_in(defaults: &NSUserDefaults, choice: PoemLanguageChoice) {
    let value = NSString::from_str(choice.as_str());
    unsafe {
        defaults.setObject_forKey(Some(&value), ns_string!("poemLanguage"));
    }
    let _ = defaults.synchronize();
}

fn set_poem_language_choice(choice: PoemLanguageChoice) {
    set_poem_language_choice_in(&preference_defaults(), choice);
}

fn poem_language_choice_from_menu_id(id: &str) -> Option<PoemLanguageChoice> {
    match id {
        "poem_language_auto" => Some(PoemLanguageChoice::Auto),
        "poem_language_zh" => Some(PoemLanguageChoice::Zh),
        "poem_language_en" => Some(PoemLanguageChoice::En),
        _ => None,
    }
}

/// 三个菜单项互斥勾选状态：(跟随系统语言, 中文, English)。
fn poem_language_menu_checks(choice: PoemLanguageChoice) -> (bool, bool, bool) {
    match choice {
        PoemLanguageChoice::Auto => (true, false, false),
        PoemLanguageChoice::Zh => (false, true, false),
        PoemLanguageChoice::En => (false, false, true),
    }
}

fn resolved_poem_language() -> String {
    resolve_poem_language(system_preferred_language().as_deref(), poem_language_choice())
        .to_string()
}

/// 启动时按「诗词语言」偏好与系统首选语言返回诗词语言 "zh" 或 "en"。
#[tauri::command]
fn system_language() -> String {
    resolved_poem_language()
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

fn visible_frame_for_screen(screen: &NSScreen) -> ScreenRect {
    let visible = screen.visibleFrame();
    ScreenRect {
        x: visible.origin.x,
        y: visible.origin.y,
        width: visible.size.width,
        height: visible.size.height,
    }
}

/// 窗口当前所在屏幕的可见区域（卡片已显示时改尺寸/重锚用，不跟随鼠标跳到别的屏）。
fn visible_frame_for_window(window: &WebviewWindow) -> Option<ScreenRect> {
    let Ok(ns_window) = window.ns_window() else {
        return None;
    };
    let ns_window = unsafe { &*(ns_window as *const NSWindow) };
    let screen = ns_window.screen()?;
    Some(visible_frame_for_screen(&screen))
}

/// 选择改尺寸时要用的可见区域：窗口已显示时用窗口所在屏，隐藏时用鼠标所在屏。
fn fit_visible_frame(
    card_visible: bool,
    window_screen: Option<ScreenRect>,
    cursor_screen: Option<ScreenRect>,
) -> Option<ScreenRect> {
    if card_visible {
        window_screen.or(cursor_screen)
    } else {
        cursor_screen
    }
}

#[derive(Debug, Clone, Copy, PartialEq)]
struct CardPlacement {
    height: f64,
    x: f64,
    y: f64,
}

/// 在给定屏幕的可见区域内算出卡片高度与右下角锚点（距右下各 24pt）。
fn card_placement(desired: f64, window_width: f64, visible: ScreenRect) -> CardPlacement {
    let height = clamp_card_height(desired, visible.height);
    let (x, y) = bottom_right_origin(visible, window_width);
    CardPlacement { height, x, y }
}

fn move_ns_window(window: &WebviewWindow, x: f64, y: f64) {
    let Ok(ns_window) = window.ns_window() else {
        return;
    };
    let ns_window = unsafe { &*(ns_window as *const NSWindow) };
    ns_window.setFrameOrigin(NSPoint::new(x, y));
}

/// 首次显示（或隐藏时）按鼠标所在屏定位到右下角 24pt。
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
    move_ns_window(window, x, y);
}

/// 先按窗口当前尺寸定位，再显示并取焦点。
fn position_and_show(window: &WebviewWindow) {
    position_card_bottom_right(window);
    let _ = window.show();
    let _ = window.set_focus();
}

static FRONTEND_READY: AtomicBool = AtomicBool::new(false);
static SHOW_PENDING: AtomicBool = AtomicBool::new(false);
static INSTANCE_READY_MARKED: AtomicBool = AtomicBool::new(false);

const CARD_WIDTH: f64 = 360.0;
const MIN_CARD_HEIGHT: f64 = 200.0;

/// 卡片高度限制在屏幕可见区域内：上下各留 24pt 边距，最小 200pt。
fn clamp_card_height(desired: f64, visible_height: f64) -> f64 {
    let max_height = (visible_height - 2.0 * CARD_MARGIN).max(MIN_CARD_HEIGHT);
    desired.clamp(MIN_CARD_HEIGHT, max_height)
}

/// 按当前诗卡内容需要的高度设置卡片（宽固定 360 逻辑点）：
/// - 卡片隐藏（首次显示前）时按鼠标所在屏的可见范围限制高度；
/// - 卡片已显示时按窗口当前所在屏（选中屏幕）限制高度并重新锚定右下角 24pt，
///   鼠标移到别的屏时卡片不会跳屏。
/// 返回实际使用的高度（逻辑点），供前端判断正文是否需要滚动。
#[tauri::command]
async fn fit_card_height(app: AppHandle, height: f64) -> Result<f64, String> {
    let (tx, rx) = std::sync::mpsc::channel();
    let handle = app.clone();
    app.run_on_main_thread(move || {
        let window = handle.get_webview_window("card");
        let card_visible = window
            .as_ref()
            .map(|w| w.is_visible().unwrap_or(false))
            .unwrap_or(false);
        let window_screen = window.as_ref().and_then(visible_frame_for_window);
        let cursor_screen = MainThreadMarker::new().and_then(visible_frame_for_cursor);
        let visible = fit_visible_frame(card_visible, window_screen, cursor_screen);
        let placement = visible.map(|screen| card_placement(height, CARD_WIDTH, screen));
        let actual = placement
            .map(|placement| placement.height)
            .unwrap_or_else(|| height.max(MIN_CARD_HEIGHT));
        if let Some(window) = window {
            let _ = window.set_size(tauri::LogicalSize::new(CARD_WIDTH, actual));
            if card_visible {
                if let Some(placement) = placement {
                    move_ns_window(&window, placement.x, placement.y);
                } else {
                    position_card_bottom_right(&window);
                }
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
        Ok(InstanceLock::Acquired(file)) => Some(file),
        Ok(InstanceLock::Held) => {
            // 等主实例进入事件循环并持有就绪锁后再通知，覆盖几乎同时冷启动的竞态。
            match wait_for_primary_ready_at(
                &instance_ready_lock_path(),
                Duration::from_secs(5),
            ) {
                Ok(true) => {
                    notify_existing_instance();
                    return;
                }
                Ok(false) => {
                    eprintln!("过雨：等待已有实例就绪超时，仍发送显示请求后退出");
                    notify_existing_instance();
                    return;
                }
                Err(message) => {
                    eprintln!("过雨启动失败：{message}");
                    std::process::exit(1);
                }
            }
        }
        Err(message) => {
            eprintln!("过雨启动失败：{message}");
            std::process::exit(1);
        }
    };

    let app = tauri::Builder::default()
        .setup(|app| {
            app.set_activation_policy(ActivationPolicy::Accessory);

            let paused = Arc::new(AtomicBool::new(false));
            let menu_language = menu_language();
            let labels = menu_labels(menu_language);

            let pause = CheckMenuItem::with_id(
                app,
                "pause_auto_show",
                labels.pause_auto_show,
                true,
                false,
                None::<&str>,
            )?;
            let default_background = CheckMenuItem::with_id(
                app,
                "show_background_by_default",
                labels.show_background_by_default,
                true,
                show_background_by_default(),
                None::<&str>,
            )?;
            let (auto_checked, zh_checked, en_checked) =
                poem_language_menu_checks(poem_language_choice());
            let language_auto = CheckMenuItem::with_id(
                app,
                "poem_language_auto",
                labels.follow_system_language,
                true,
                auto_checked,
                None::<&str>,
            )?;
            let language_zh = CheckMenuItem::with_id(
                app,
                "poem_language_zh",
                labels.poem_language_zh,
                true,
                zh_checked,
                None::<&str>,
            )?;
            let language_en = CheckMenuItem::with_id(
                app,
                "poem_language_en",
                labels.poem_language_en,
                true,
                en_checked,
                None::<&str>,
            )?;
            let language_submenu = Submenu::with_id_and_items(
                app,
                "poem_language",
                labels.poem_language,
                true,
                &[&language_auto, &language_zh, &language_en],
            )?;
            let version = MenuItem::with_id(
                app,
                "version",
                version_menu_label_for(menu_language, &app.package_info().version.to_string()),
                false,
                None::<&str>,
            )?;
            let quit = MenuItem::with_id(app, "quit", labels.quit, true, None::<&str>)?;
            let menu = Menu::with_items(
                app,
                &[
                    &pause,
                    &default_background,
                    &language_submenu,
                    &version,
                    &quit,
                ],
            )?;

            let pause_in_menu = pause.clone();
            let paused_in_menu = Arc::clone(&paused);
            let default_background_in_menu = default_background.clone();
            let language_auto_in_menu = language_auto.clone();
            let language_zh_in_menu = language_zh.clone();
            let language_en_in_menu = language_en.clone();

            TrayIconBuilder::with_id("tray")
                .icon_templated(Image::from_bytes(include_bytes!("../icons/tray.png"))?)
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(move |app, event| {
                    let menu_id = event.id().0.as_str();
                    if menu_id == "pause_auto_show" {
                        let checked = pause_in_menu.is_checked().unwrap_or(false);
                        paused_in_menu.store(checked, Ordering::SeqCst);
                    } else if menu_id == "show_background_by_default" {
                        let checked = default_background_in_menu.is_checked().unwrap_or(false);
                        set_show_background_by_default(checked);
                        let _ = app.emit("background-default-changed", checked);
                    } else if let Some(choice) = poem_language_choice_from_menu_id(menu_id) {
                        set_poem_language_choice(choice);
                        let (auto_checked, zh_checked, en_checked) =
                            poem_language_menu_checks(choice);
                        let _ = language_auto_in_menu.set_checked(auto_checked);
                        let _ = language_zh_in_menu.set_checked(zh_checked);
                        let _ = language_en_in_menu.set_checked(en_checked);
                        let language = resolve_poem_language(
                            system_preferred_language().as_deref(),
                            choice,
                        );
                        let _ = app.emit("language-changed", language);
                    } else if menu_id == "quit" {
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

    app.run(|app_handle, event| match event {
        // 先让事件循环至少跑完一轮，确保分布式通知能送达已注册的观察者，
        // 再持有就绪锁放行后启动实例的显示请求。
        tauri::RunEvent::MainEventsCleared => mark_instance_ready(),
        tauri::RunEvent::Reopen { .. } => show_card_on_reopen(app_handle),
        _ => {}
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn flock_错误分类() {
        // macOS：EWOULDBLOCK/EAGAIN = 35，EINTR = 4，EBADF = 9，ENOLCK = 77。
        assert_eq!(classify_flock_error(35), FlockStatus::Held);
        assert_eq!(classify_flock_error(4), FlockStatus::Retry);
        assert_eq!(classify_flock_error(9), FlockStatus::Failed(9));
        assert_eq!(classify_flock_error(77), FlockStatus::Failed(77));
    }

    #[test]
    fn flock_非法描述符返回错误而不是锁被占用() {
        match flock_fd(-1) {
            FlockStatus::Failed(errno) => assert_ne!(errno, 0),
            other => panic!("expected Failed, got {other:?}"),
        }
    }

    #[test]
    fn 锁被占用时返回已占用且释放后可重新获取() {
        let path = std::env::temp_dir().join(format!(
            "guoyu-lock-test-{}.lock",
            std::process::id()
        ));
        let _ = std::fs::remove_file(&path);

        let first = try_acquire_instance_lock_at(&path).expect("first lock should succeed");
        assert!(matches!(first, InstanceLock::Acquired(_)));
        let second = try_acquire_instance_lock_at(&path).expect("second attempt should not error");
        assert!(matches!(second, InstanceLock::Held));

        drop(first);
        // 并行测试里其它用例可能临时 fork 子进程（如 defaults），短暂继承已打开 fd；
        // 稍等重试直到旧 fd 全部关闭。
        let relock_deadline = Instant::now() + Duration::from_secs(1);
        let third = loop {
            match try_acquire_instance_lock_at(&path).expect("relock attempt") {
                InstanceLock::Acquired(file) => break file,
                InstanceLock::Held => {
                    assert!(
                        Instant::now() < relock_deadline,
                        "锁在释放后仍长时间被占用"
                    );
                    std::thread::sleep(Duration::from_millis(10));
                }
            }
        };
        drop(third);
        let _ = std::fs::remove_file(&path);
    }

    #[test]
    fn 锁文件无法打开时返回明确错误() {
        let dir = std::env::temp_dir().join(format!(
            "guoyu-lock-test-dir-{}",
            std::process::id()
        ));
        std::fs::create_dir_all(&dir).expect("create temp test dir");
        let error = try_acquire_instance_lock_at(&dir).expect_err("directory path should fail");
        assert!(error.contains("无法打开实例锁文件"), "{error}");
        let _ = std::fs::remove_dir(&dir);
    }

    #[test]
    fn 等待主实例就绪_持有就绪锁时立即返回() {
        let path = std::env::temp_dir().join(format!(
            "guoyu-ready-test-{}.lock",
            std::process::id()
        ));
        let _ = std::fs::remove_file(&path);

        let ready = acquire_ready_lock_at(&path).expect("acquire ready lock");
        let observed = wait_for_primary_ready_at(&path, Duration::from_millis(200))
            .expect("wait should see held ready lock");
        assert!(observed);
        drop(ready);

        let timeout_deadline = Instant::now() + Duration::from_secs(1);
        let mut timed_out = false;
        while Instant::now() < timeout_deadline {
            let observed = wait_for_primary_ready_at(&path, Duration::from_millis(40))
                .expect("unheld ready lock probe");
            if !observed {
                timed_out = true;
                break;
            }
        }
        assert!(timed_out, "就绪锁释放后应探测到未持有");
        let _ = std::fs::remove_file(&path);
    }

    #[test]
    fn 等待主实例就绪_未就绪时轮询直到主实例持有() {
        let path = std::env::temp_dir().join(format!(
            "guoyu-ready-race-test-{}.lock",
            std::process::id()
        ));
        let _ = std::fs::remove_file(&path);

        let primary_path = path.clone();
        let primary = std::thread::spawn(move || {
            std::thread::sleep(Duration::from_millis(60));
            acquire_ready_lock_at(&primary_path).expect("acquire ready lock after startup")
        });
        let observed = wait_for_primary_ready_at(&path, Duration::from_millis(1000))
            .expect("wait should eventually see ready lock");
        assert!(observed);
        let held = primary.join().expect("primary thread");
        drop(held);
        let _ = std::fs::remove_file(&path);
    }

    #[test]
    fn 版本菜单文案() {
        assert_eq!(version_menu_label_for(MenuLanguage::Simplified, "0.5.0"), "版本 0.5.0");
        assert_eq!(version_menu_label_for(MenuLanguage::Traditional, "0.5.0"), "版本 0.5.0");
        assert_eq!(version_menu_label_for(MenuLanguage::English, "0.5.0"), "Version 0.5.0");
        assert_eq!(env!("CARGO_PKG_VERSION"), "0.5.1");
        assert_eq!(
            version_menu_label_for(MenuLanguage::Simplified, env!("CARGO_PKG_VERSION")),
            "版本 0.5.1"
        );
        assert_eq!(
            version_menu_label_for(MenuLanguage::English, env!("CARGO_PKG_VERSION")),
            "Version 0.5.1"
        );
    }

    #[test]
    fn 菜单语言按系统首选界面语言映射() {
        // 中文语言标签默认简体：zh / zh-CN / zh-SG / zh-MY / 缺少脚本的其它地区
        for tag in [
            "zh",
            "ZH",
            " zh ",
            "zh-CN",
            "zh_CN",
            "zh-SG",
            "zh-MY",
            "zh-US",
            "zh-Hans",
            "zh-Hans-CN",
            "zh_hans_cn",
            "zh-Hans-TW", // 显式脚本优先于地区：Hans → 简体
            "zh-Hans-HK",
        ] {
            assert_eq!(
                menu_language_for_preferred_language(Some(tag)),
                MenuLanguage::Simplified,
                "{tag}"
            );
        }
        // 缺少脚本时地区 TW/HK/MO → 繁体；显式 Hant 优先 → 繁体
        for tag in [
            "zh-TW",
            "zh-HK",
            "zh-MO",
            "ZH-tw",
            "zh_TW",
            "zh_hk",
            "zh-Hant",
            "zh-Hant-TW",
            "zh-Hant-HK",
            "zh-Hant-CN", // 显式脚本优先于地区：Hant → 繁体
            "zh_hant_hk",
        ] {
            assert_eq!(
                menu_language_for_preferred_language(Some(tag)),
                MenuLanguage::Traditional,
                "{tag}"
            );
        }
        // 非中文语言（含英文、日文等不支持语言）、空/缺失 → 英文
        for tag in ["en", "en-US", "ja-JP", "fr-FR", "de-DE", "zhx", "eng", "", "   "] {
            assert_eq!(
                menu_language_for_preferred_language(Some(tag)),
                MenuLanguage::English,
                "{tag}"
            );
        }
        assert_eq!(
            menu_language_for_preferred_language(None),
            MenuLanguage::English
        );
    }

    #[test]
    fn 中文标签的书写系统地区只取标签内部且不改变自动选诗() {
        // 菜单书写系统看中文标签内部的 region 子标签（与 AppleLocale/系统地区无关；
        // 该函数只接收首选语言标签，不读取 currentLocale/AppleLocale）
        assert_eq!(
            menu_language_for_preferred_language(Some("zh-TW")),
            MenuLanguage::Traditional
        );
        assert_eq!(
            menu_language_for_preferred_language(Some("zh-CN")),
            MenuLanguage::Simplified
        );
        // 自动选诗仍只看首选语言第一项是否 zh*：zh-TW 首选仍选中文诗
        assert_eq!(
            resolve_poem_language(Some("zh-TW"), PoemLanguageChoice::Auto),
            "zh"
        );
        assert_eq!(
            resolve_poem_language(Some("zh-CN"), PoemLanguageChoice::Auto),
            "zh"
        );
        assert_eq!(
            resolve_poem_language(Some("zh-Hant-HK"), PoemLanguageChoice::Auto),
            "zh"
        );
        // 次选中文不覆盖首选英文
        assert_eq!(language_for_preferred_languages(&["en-US", "zh-TW"]), "en");
        assert_eq!(language_for_preferred_languages(&["zh-TW", "en-US"]), "zh");
        // 非中文首选一律英文诗
        assert_eq!(
            resolve_poem_language(Some("ja-JP"), PoemLanguageChoice::Auto),
            "en"
        );
        assert_eq!(
            resolve_poem_language(Some("fr-FR"), PoemLanguageChoice::Auto),
            "en"
        );
    }

    #[test]
    fn 菜单文案随界面语言完整映射且语言自称不翻译() {
        let s = menu_labels(MenuLanguage::Simplified);
        assert_eq!(s.pause_auto_show, "暂停自动弹出");
        assert_eq!(s.show_background_by_default, "默认显示诗词背景");
        assert_eq!(s.poem_language, "诗词语言");
        assert_eq!(s.follow_system_language, "跟随系统语言");
        assert_eq!(s.poem_language_zh, "中文");
        assert_eq!(s.poem_language_en, "English");
        assert_eq!(
            version_menu_label_for(MenuLanguage::Simplified, "0.5.1"),
            "版本 0.5.1"
        );
        assert_eq!(s.quit, "退出");

        let t = menu_labels(MenuLanguage::Traditional);
        assert_eq!(t.pause_auto_show, "暫停自動彈出");
        assert_eq!(t.show_background_by_default, "預設顯示詩詞背景");
        assert_eq!(t.poem_language, "詩詞語言");
        assert_eq!(t.follow_system_language, "跟隨系統語言");
        assert_eq!(t.poem_language_zh, "中文");
        assert_eq!(t.poem_language_en, "English");
        assert_eq!(
            version_menu_label_for(MenuLanguage::Traditional, "0.5.1"),
            "版本 0.5.1"
        );
        assert_eq!(t.quit, "結束");

        let e = menu_labels(MenuLanguage::English);
        assert_eq!(e.pause_auto_show, "Pause Auto Show");
        assert_eq!(e.show_background_by_default, "Show Background by Default");
        assert_eq!(e.poem_language, "Poem Language");
        assert_eq!(e.follow_system_language, "Follow System Language");
        assert_eq!(e.poem_language_zh, "中文");
        assert_eq!(e.poem_language_en, "English");
        assert_eq!(
            version_menu_label_for(MenuLanguage::English, "0.5.1"),
            "Version 0.5.1"
        );
        assert_eq!(e.quit, "Quit");

        // 诗词语言两个选项用各自语言自称，不随菜单语言翻译
        assert_eq!(s.poem_language_zh, t.poem_language_zh);
        assert_eq!(t.poem_language_zh, e.poem_language_zh);
        assert_eq!(s.poem_language_en, t.poem_language_en);
        assert_eq!(t.poem_language_en, e.poem_language_en);
    }

    #[test]
    fn 菜单语言只由首选界面语言决定且不受诗词语言手动选择影响() {
        // 简体中文界面（首选 zh-Hans，地区 US 不参与）：菜单简体中文、自动诗词中文
        assert_eq!(
            menu_language_for_preferred_language(Some("zh-Hans")),
            MenuLanguage::Simplified
        );
        assert_eq!(
            resolve_poem_language(Some("zh-Hans"), PoemLanguageChoice::Auto),
            "zh"
        );
        // 英文界面 / 英文首选（地区 HK 不参与）：菜单英文、自动诗词英文
        assert_eq!(
            menu_language_for_preferred_language(Some("en")),
            MenuLanguage::English
        );
        assert_eq!(
            resolve_poem_language(Some("en"), PoemLanguageChoice::Auto),
            "en"
        );
        // 简体中文界面 + 首选 zh-Hans-US
        assert_eq!(
            menu_language_for_preferred_language(Some("zh-Hans-US")),
            MenuLanguage::Simplified
        );
        // 繁体中文界面
        assert_eq!(
            menu_language_for_preferred_language(Some("zh-Hant-TW")),
            MenuLanguage::Traditional
        );
        // 手动切诗词语言不改变菜单语言（菜单语言函数不接收诗词偏好）
        let menu_lang_en = menu_language_for_preferred_language(Some("en"));
        assert_eq!(
            resolve_poem_language(Some("en"), PoemLanguageChoice::Zh),
            "zh"
        );
        assert_eq!(
            resolve_poem_language(Some("en"), PoemLanguageChoice::En),
            "en"
        );
        assert_eq!(menu_lang_en, MenuLanguage::English);
        let menu_lang_zh = menu_language_for_preferred_language(Some("zh-Hans"));
        assert_eq!(
            resolve_poem_language(Some("zh-Hans"), PoemLanguageChoice::En),
            "en"
        );
        assert_eq!(
            resolve_poem_language(Some("zh-Hans"), PoemLanguageChoice::Zh),
            "zh"
        );
        assert_eq!(menu_lang_zh, MenuLanguage::Simplified);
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
    fn 诗词语言选项解析与菜单互斥() {
        assert_eq!(PoemLanguageChoice::parse(None), PoemLanguageChoice::Auto);
        assert_eq!(PoemLanguageChoice::parse(Some("")), PoemLanguageChoice::Auto);
        assert_eq!(PoemLanguageChoice::parse(Some("fr")), PoemLanguageChoice::Auto);
        assert_eq!(PoemLanguageChoice::parse(Some("auto")), PoemLanguageChoice::Auto);
        assert_eq!(PoemLanguageChoice::parse(Some("zh")), PoemLanguageChoice::Zh);
        assert_eq!(PoemLanguageChoice::parse(Some(" ZH ")), PoemLanguageChoice::Zh);
        assert_eq!(PoemLanguageChoice::parse(Some("en")), PoemLanguageChoice::En);
        assert_eq!(PoemLanguageChoice::parse(Some("EN")), PoemLanguageChoice::En);

        // 跟随系统语言（Auto）：只看首选语言第一项，zh* → zh，其余 → en
        for tag in [
            "zh",
            "zh-Hans",
            "zh-Hant",
            "zh-CN",
            "zh-HK",
            "zh-TW",
            "zh-MO",
            "zh-SG",
            "zh-Hans-US",
            "ZH-hant-tw",
        ] {
            assert_eq!(
                resolve_poem_language(Some(tag), PoemLanguageChoice::Auto),
                "zh",
                "{tag}"
            );
        }
        for tag in ["en", "en-US", "ja-JP", "fr-FR", "de-DE", "", "   "] {
            assert_eq!(
                resolve_poem_language(Some(tag), PoemLanguageChoice::Auto),
                "en",
                "{tag}"
            );
        }
        assert_eq!(resolve_poem_language(None, PoemLanguageChoice::Auto), "en");
        // 手动覆盖系统首选
        assert_eq!(resolve_poem_language(Some("en-US"), PoemLanguageChoice::Zh), "zh");
        assert_eq!(resolve_poem_language(Some("zh-Hans"), PoemLanguageChoice::En), "en");
        assert_eq!(resolve_poem_language(Some("ja-JP"), PoemLanguageChoice::Zh), "zh");
        assert_eq!(resolve_poem_language(Some("zh-Hant"), PoemLanguageChoice::En), "en");
        assert_eq!(resolve_poem_language(None, PoemLanguageChoice::Zh), "zh");
        assert_eq!(resolve_poem_language(None, PoemLanguageChoice::En), "en");
        // 次选中文不能覆盖首选英文（只看列表第一项）
        assert_eq!(language_for_preferred_languages(&["en-US", "zh-Hans-CN"]), "en");
        assert_eq!(language_for_preferred_languages(&["zh-Hant-TW", "en-US"]), "zh");
        assert_eq!(language_for_preferred_languages(&[]), "en");

        // 三个菜单项互斥：任何选项下只有一个勾选
        for choice in [
            PoemLanguageChoice::Auto,
            PoemLanguageChoice::Zh,
            PoemLanguageChoice::En,
        ] {
            let (auto_c, zh_c, en_c) = poem_language_menu_checks(choice);
            assert_eq!(auto_c as u8 + zh_c as u8 + en_c as u8, 1);
        }
        assert_eq!(
            poem_language_menu_checks(PoemLanguageChoice::Auto),
            (true, false, false)
        );
        assert_eq!(
            poem_language_menu_checks(PoemLanguageChoice::Zh),
            (false, true, false)
        );
        assert_eq!(
            poem_language_menu_checks(PoemLanguageChoice::En),
            (false, false, true)
        );
        assert_eq!(
            poem_language_choice_from_menu_id("poem_language_auto"),
            Some(PoemLanguageChoice::Auto)
        );
        assert_eq!(
            poem_language_choice_from_menu_id("poem_language_zh"),
            Some(PoemLanguageChoice::Zh)
        );
        assert_eq!(
            poem_language_choice_from_menu_id("poem_language_en"),
            Some(PoemLanguageChoice::En)
        );
        assert_eq!(poem_language_choice_from_menu_id("pause_auto_show"), None);
    }

    #[test]
    fn 诗词语言偏好跨实例保存且不影响其它偏好() {
        let suite = format!("guoyu-unit-lang-{}", std::process::id());
        let suite_name = NSString::from_str(&suite);
        let lang_key = ns_string!("poemLanguage");
        let bg_key = ns_string!("showBackgroundByDefault");
        let _ = std::process::Command::new("defaults")
            .args(["delete", &suite])
            .stdout(std::process::Stdio::null())
            .stderr(std::process::Stdio::null())
            .status();

        {
            let defaults = preference_defaults_for_suite(Some(&suite));
            defaults.removePersistentDomainForName(&suite_name);
            let _ = defaults.synchronize();
            // 键不存在 → auto，读取不写入偏好
            assert_eq!(
                poem_language_choice_in(&defaults),
                PoemLanguageChoice::Auto
            );
            assert!(defaults.objectForKey(lang_key).is_none());
            // 其它偏好已有显式 false，后续切换诗词语言不能覆盖它
            defaults.setBool_forKey(false, bg_key);
            set_poem_language_choice_in(&defaults, PoemLanguageChoice::En);
            assert_eq!(
                poem_language_choice_in(&defaults),
                PoemLanguageChoice::En
            );
            assert!(!show_background_by_default_in(&defaults));
        }
        {
            let reopened = preference_defaults_for_suite(Some(&suite));
            assert_eq!(
                poem_language_choice_in(&reopened),
                PoemLanguageChoice::En
            );
            assert!(!show_background_by_default_in(&reopened));
            // 无效偏好值 → 等同跟随系统
            let invalid = NSString::from_str("fr");
            unsafe {
                reopened.setObject_forKey(Some(&invalid), lang_key);
            }
            let _ = reopened.synchronize();
            assert_eq!(
                poem_language_choice_in(&reopened),
                PoemLanguageChoice::Auto
            );
            set_poem_language_choice_in(&reopened, PoemLanguageChoice::Zh);
            assert_eq!(
                poem_language_choice_in(&reopened),
                PoemLanguageChoice::Zh
            );
            assert!(!show_background_by_default_in(&reopened));
            set_poem_language_choice_in(&reopened, PoemLanguageChoice::Auto);
            assert_eq!(
                poem_language_choice_in(&reopened),
                PoemLanguageChoice::Auto
            );
            reopened.removePersistentDomainForName(&suite_name);
            let _ = reopened.synchronize();
        }
        let _ = std::process::Command::new("defaults")
            .args(["delete", &suite])
            .stdout(std::process::Stdio::null())
            .stderr(std::process::Stdio::null())
            .status();
        if let Ok(home) = std::env::var("HOME") {
            let path = format!("{home}/Library/Preferences/{suite}.plist");
            let _ = std::fs::remove_file(path);
        }
    }

    #[test]
    fn 按首选语言选择诗词语言() {
        for tag in [
            "zh",
            "zh-Hans",
            "zh-Hant",
            "zh-CN",
            "zh-HK",
            "zh-TW",
            "zh-MO",
            "zh-SG",
            "zh-Hans-US",
            "zh-Hant-TW",
            " ZH ",
        ] {
            assert_eq!(language_for_preferred_language(Some(tag)), "zh", "{tag}");
        }
        for tag in ["en", "en-US", "ja-JP", "fr-FR", "de-DE", "ko", ""] {
            assert_eq!(language_for_preferred_language(Some(tag)), "en", "{tag}");
        }
        assert_eq!(language_for_preferred_language(None), "en");
        // 首选英文、次选中文：不扫描整个列表，结果为英文
        assert_eq!(language_for_preferred_languages(&["en-US", "zh-Hans-CN"]), "en");
        assert_eq!(language_for_preferred_languages(&["ja-JP", "zh-Hans"]), "en");
    }

    #[test]
    fn 背景默认显示偏好按独立测试域读写并可清理() {
        let suite = format!("guoyu-unit-test-{}", std::process::id());
        let suite_name = NSString::from_str(&suite);
        let key = ns_string!("showBackgroundByDefault");
        let _ = std::process::Command::new("defaults")
            .args(["delete", &suite])
            .stdout(std::process::Stdio::null())
            .stderr(std::process::Stdio::null())
            .status();

        {
            let defaults = preference_defaults_for_suite(Some(&suite));
            defaults.removePersistentDomainForName(&suite_name);
            let _ = defaults.synchronize();
            // 键不存在（尚未设置）→ 默认打开 true，且读取不会写入偏好
            assert!(show_background_by_default_in(&defaults));
            assert!(defaults.objectForKey(key).is_none());

            // 显式 false：当前与新的实例（跨重启语义）都返回 false
            defaults.setBool_forKey(false, key);
            let _ = defaults.synchronize();
            assert!(!show_background_by_default_in(&defaults));
        }
        {
            let reopened = preference_defaults_for_suite(Some(&suite));
            assert!(reopened.objectForKey(key).is_some());
            assert!(!show_background_by_default_in(&reopened));

            // 显式 true
            reopened.setBool_forKey(true, key);
            let _ = reopened.synchronize();
            assert!(show_background_by_default_in(&reopened));
        }
        {
            let reopened = preference_defaults_for_suite(Some(&suite));
            assert!(show_background_by_default_in(&reopened));
            reopened.removePersistentDomainForName(&suite_name);
            let _ = reopened.synchronize();
        }
        // 通过 defaults 删除测试 suite，再把空 plist 文件删掉，不触碰真实用户偏好
        let _ = std::process::Command::new("defaults")
            .args(["delete", &suite])
            .stdout(std::process::Stdio::null())
            .stderr(std::process::Stdio::null())
            .status();
        if let Ok(home) = std::env::var("HOME") {
            let path = format!("{home}/Library/Preferences/{suite}.plist");
            let _ = std::fs::remove_file(path);
        }
    }

    #[test]
    fn 窗口已显示时改尺寸按窗口所在屏限制和重锚而不是鼠标屏() {
        // 屏 A：卡片当前所在屏（可见 1800x1130）
        let screen_a = ScreenRect {
            x: 0.0,
            y: 0.0,
            width: 1800.0,
            height: 1130.0,
        };
        // 屏 B：鼠标后来移到的副屏（负坐标，可见高 700）
        let screen_b = ScreenRect {
            x: -1200.0,
            y: -100.0,
            width: 1200.0,
            height: 700.0,
        };
        // 已显示：鼠标在 B 仍选窗口所在的 A
        assert_eq!(
            fit_visible_frame(true, Some(screen_a), Some(screen_b)),
            Some(screen_a)
        );
        // 隐藏→显示：仍按鼠标所在屏 B
        assert_eq!(
            fit_visible_frame(false, Some(screen_a), Some(screen_b)),
            Some(screen_b)
        );
        // 已显示但取不到窗口屏时回退鼠标屏
        assert_eq!(
            fit_visible_frame(true, None, Some(screen_b)),
            Some(screen_b)
        );

        // 在 A 上改尺寸：长内容 1200 clamp 到 1130-48=1082，右下 24pt 锚点在 A
        let on_a = card_placement(1200.0, 360.0, screen_a);
        assert_eq!(on_a.height, 1082.0);
        assert_eq!((on_a.x, on_a.y), (1416.0, 24.0));
        // 若错误按鼠标所在的 B 计算，会被 clamp 到 652 并移到负坐标副屏 B
        let on_b = card_placement(1200.0, 360.0, screen_b);
        assert_eq!(on_b.height, 652.0);
        assert_eq!((on_b.x, on_b.y), (-384.0, -76.0));
        // 已显示时实际选择 A 上计算：短内容按自然高度，锚点仍在 A 右下 24pt
        let placement = card_placement(
            400.0,
            360.0,
            fit_visible_frame(true, Some(screen_a), Some(screen_b)).unwrap(),
        );
        assert_eq!(placement.height, 400.0);
        assert_eq!((placement.x, placement.y), (1416.0, 24.0));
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
