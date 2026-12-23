//! The accent color picked in Windows Settings. Other systems return `None`
//! and the screen uses its own blue.

use serde::Serialize;

/// Windows makes lighter and darker versions of the accent. These are the two
/// its own apps use for buttons in each mode.
#[derive(Serialize, Clone, Debug)]
pub struct Accent {
    pub light_mode: String,
    pub dark_mode: String,
}

#[cfg(windows)]
mod system {
    use super::Accent;
    use tauri::{AppHandle, Emitter, Manager};
    use windows::{
        Foundation::TypedEventHandler,
        UI::ViewManagement::{UIColorType, UISettings},
    };

    fn hex(settings: &UISettings, kind: UIColorType) -> windows::core::Result<String> {
        let c = settings.GetColorValue(kind)?;
        Ok(format!("#{:02x}{:02x}{:02x}", c.R, c.G, c.B))
    }

    fn from(settings: &UISettings) -> windows::core::Result<Accent> {
        Ok(Accent {
            light_mode: hex(settings, UIColorType::AccentDark1)?,
            dark_mode: hex(settings, UIColorType::AccentLight2)?,
        })
    }

    pub fn read() -> Option<Accent> {
        from(&UISettings::new().ok()?).ok()
    }

    /// Windows reports a black background in dark mode and a white one in light mode.
    pub fn is_dark() -> bool {
        UISettings::new()
            .and_then(|settings| settings.GetColorValue(UIColorType::Background))
            .is_ok_and(|c| c.R < 128)
    }

    /// Kept for as long as the app runs, because dropping it ends the updates.
    struct Watcher(#[allow(dead_code)] UISettings);

    pub fn watch(app: &AppHandle) -> windows::core::Result<()> {
        let settings = UISettings::new()?;
        let handle = app.clone();
        settings.ColorValuesChanged(&TypedEventHandler::new(move |_, _| {
            let _ = handle.emit("accent-changed", read());
            Ok(())
        }))?;
        app.manage(Watcher(settings));
        Ok(())
    }

    #[cfg(test)]
    #[test]
    fn windows_reports_an_accent() {
        let accent = read().expect("no accent color");
        assert_eq!((accent.light_mode.len(), accent.dark_mode.len()), (7, 7));
    }
}

#[cfg(windows)]
pub use system::is_dark;

#[tauri::command]
pub fn get_accent() -> Option<Accent> {
    #[cfg(windows)]
    return system::read();
    #[cfg(not(windows))]
    None
}

#[cfg_attr(not(windows), allow(unused_variables))]
pub fn watch(app: &tauri::AppHandle) {
    #[cfg(windows)]
    if let Err(e) = system::watch(app) {
        eprintln!("Accent color changes won't be followed: {e}");
    }
}
