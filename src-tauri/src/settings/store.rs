/// Persistent storage for application settings.

use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use thiserror::Error;

/// User-selected theme.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Theme {
    Light,
    Dark,
    System,
}

impl Default for Theme {
    fn default() -> Self {
        Theme::System
    }
}

/// Update channel for auto-updater.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum UpdateChannel {
    Stable,
    Beta,
}

impl Default for UpdateChannel {
    fn default() -> Self {
        UpdateChannel::Stable
    }
}

/// Application settings persisted to disk.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AppSettings {
    /// UI theme preference.
    #[serde(default)]
    pub theme: Theme,

    /// Auto-update channel.
    #[serde(default)]
    pub update_channel: UpdateChannel,

    /// Whether the first-launch onboarding has been completed.
    #[serde(default)]
    pub first_launch_done: bool,
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            theme: Theme::default(),
            update_channel: UpdateChannel::default(),
            first_launch_done: false,
        }
    }
}

/// Errors that can occur reading/writing settings.
#[derive(Debug, Error)]
pub enum SettingsError {
    #[error("IO error: {0}")]
    Io(#[from] std::io::Error),
    #[error("JSON error: {0}")]
    Json(#[from] serde_json::Error),
}

/// Resolve the settings file path inside the given data directory.
fn settings_path(data_dir: &PathBuf) -> PathBuf {
    data_dir.join("settings.json")
}

/// Load settings from disk. Returns defaults if the file doesn't exist.
pub fn load_settings(data_dir: &PathBuf) -> Result<AppSettings, SettingsError> {
    let path = settings_path(data_dir);
    if !path.exists() {
        return Ok(AppSettings::default());
    }
    let contents = std::fs::read_to_string(&path)?;
    let settings: AppSettings = serde_json::from_str(&contents)?;
    Ok(settings)
}

/// Save settings to disk, creating the data directory if needed.
pub fn save_settings(data_dir: &PathBuf, settings: &AppSettings) -> Result<(), SettingsError> {
    std::fs::create_dir_all(data_dir)?;
    let json = serde_json::to_string_pretty(settings)?;
    std::fs::write(settings_path(data_dir), json)?;
    Ok(())
}
