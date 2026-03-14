/// Tests for IPC commands that don't require Tauri managed state.

use super::*;

#[test]
fn test_greet_returns_formatted_string() {
    let result = greet("Alice");
    assert_eq!(result, "Hello, Alice! ClawHive is running.");
}

#[test]
fn test_greet_handles_empty_name() {
    let result = greet("");
    assert_eq!(result, "Hello, ! ClawHive is running.");
}

#[tokio::test]
async fn test_import_fleet_config_parses_valid_json() {
    let json = r#"{"version":1,"devices":[{"serial":"ABC123","model":"Pixel","openclaw_port":18789,"ssh_port":8022,"wifi_ip":null}]}"#;
    let result = import_fleet_config(json.to_string()).await;
    assert!(result.is_ok());
    let config = result.unwrap();
    assert_eq!(config.version, 1);
    assert_eq!(config.devices.len(), 1);
    assert_eq!(config.devices[0].serial, "ABC123");
}

#[tokio::test]
async fn test_import_fleet_config_rejects_invalid_json() {
    let result = import_fleet_config("not json".to_string()).await;
    assert!(result.is_err());
    assert!(result.unwrap_err().contains("Invalid fleet config"));
}

#[tokio::test]
async fn test_import_fleet_config_rejects_empty_json() {
    let result = import_fleet_config("{}".to_string()).await;
    // serde requires "version" and "devices" fields
    assert!(result.is_err());
}
