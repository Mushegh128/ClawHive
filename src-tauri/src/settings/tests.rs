/// Tests for settings store.

use super::*;

#[test]
fn test_default_settings() {
    let settings = AppSettings::default();
    assert_eq!(settings.theme, Theme::System);
    assert_eq!(settings.update_channel, UpdateChannel::Stable);
    assert!(!settings.first_launch_done);
}

#[test]
fn test_load_returns_defaults_when_no_file() {
    let dir = std::env::temp_dir().join(format!("clawhive-test-{}", uuid::Uuid::new_v4()));
    let settings = load_settings(&dir).unwrap();
    assert_eq!(settings.theme, Theme::System);
    assert!(!settings.first_launch_done);
}

#[test]
fn test_save_and_load_roundtrip() {
    let dir = std::env::temp_dir().join(format!("clawhive-test-{}", uuid::Uuid::new_v4()));
    let settings = AppSettings {
        theme: Theme::Dark,
        update_channel: UpdateChannel::Beta,
        first_launch_done: true,
    };
    save_settings(&dir, &settings).unwrap();
    let loaded = load_settings(&dir).unwrap();
    assert_eq!(loaded.theme, Theme::Dark);
    assert_eq!(loaded.update_channel, UpdateChannel::Beta);
    assert!(loaded.first_launch_done);

    // Cleanup
    let _ = std::fs::remove_dir_all(&dir);
}

#[test]
fn test_serialization_format() {
    let settings = AppSettings {
        theme: Theme::Light,
        update_channel: UpdateChannel::Stable,
        first_launch_done: false,
    };
    let json = serde_json::to_string(&settings).unwrap();
    assert!(json.contains("\"light\""));
    assert!(json.contains("\"stable\""));
}

#[test]
fn test_deserialization_with_missing_fields() {
    // Settings JSON missing some fields should use defaults
    let json = r#"{"theme": "dark"}"#;
    let settings: AppSettings = serde_json::from_str(json).unwrap();
    assert_eq!(settings.theme, Theme::Dark);
    assert_eq!(settings.update_channel, UpdateChannel::Stable);
    assert!(!settings.first_launch_done);
}
