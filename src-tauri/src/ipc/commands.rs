/// Tauri IPC commands exposed to the frontend.

use std::collections::HashMap;
use std::sync::Arc;

use tauri::{AppHandle, Emitter, State};
use tokio::sync::Mutex;

use serde::Serialize;

use crate::adb::AdbClient;
use crate::fleet::{config::FleetConfig, Device, FleetManager};
use crate::installer::{InstallProgress, Installer};
use crate::settings::{self, AppSettings};
use crate::ssh::{SshPool, TerminalManager, TerminalSession};

/// Shared application state accessible from IPC commands.
pub struct AppState {
    /// The fleet manager, protected by async mutex.
    pub fleet: Arc<Mutex<FleetManager>>,
    /// ADB client shared across the app.
    pub adb: Arc<dyn AdbClient>,
    /// Active installers keyed by device serial.
    pub installers: Arc<Mutex<HashMap<String, Installer>>>,
    /// SSH connection pool for device sessions.
    pub ssh_pool: Arc<SshPool>,
    /// Active terminal sessions for Pro mode.
    pub terminals: Arc<TerminalManager>,
    /// SSH private key for terminal connections.
    pub ssh_private_key: String,
    /// Application data directory for persistent storage.
    pub data_dir: std::path::PathBuf,
}

/// Info about an opened SSH terminal session.
#[derive(Serialize)]
pub struct SshSessionInfo {
    /// Unique session ID.
    pub session_id: String,
    /// Tauri event name for receiving output.
    pub event_name: String,
}

/// Poll ADB for devices and return the current device list.
#[tauri::command]
pub async fn list_devices(state: State<'_, AppState>) -> Result<Vec<Device>, String> {
    let mut fleet = state.fleet.lock().await;
    fleet.poll().await.map_err(|e| e.to_string())?;
    Ok(fleet.devices().into_iter().cloned().collect())
}

/// Start installation on a device. Runs all steps and emits progress events.
#[tauri::command]
pub async fn start_install(
    serial: String,
    api_key: String,
    state: State<'_, AppState>,
    app: AppHandle,
) -> Result<InstallProgress, String> {
    let adb = state.adb.clone();

    let mut installer = Installer::new(adb, serial.clone());
    installer.set_api_key(api_key);

    // Run steps one by one, emitting progress after each
    while installer.current_step() != crate::installer::InstallStep::Done {
        match installer.run_step().await {
            Ok(progress) => {
                let _ = app.emit("install-progress", &progress);
            }
            Err(e) => {
                let error_progress = InstallProgress {
                    serial: serial.clone(),
                    step: installer.current_step(),
                    label: installer.current_step().label().to_string(),
                    percent: 0,
                    log: String::new(),
                    done: false,
                    error: Some(e.to_string()),
                };
                let _ = app.emit("install-progress", &error_progress);
                return Err(e.to_string());
            }
        }
    }

    let final_progress = installer.progress();
    let _ = app.emit("install-progress", &final_progress);

    // Update device state in fleet
    {
        let mut fleet = state.fleet.lock().await;
        fleet.set_device_state(&serial, crate::fleet::DeviceState::Ready);
    }

    Ok(final_progress)
}

/// Get the current install progress for a device (if an install is active).
#[tauri::command]
pub async fn get_install_status(
    serial: String,
    state: State<'_, AppState>,
) -> Result<Option<InstallProgress>, String> {
    let installers = state.installers.lock().await;
    Ok(installers.get(&serial).map(|i| i.progress()))
}

/// Poll health stats (battery, CPU, RAM) for all active devices.
#[tauri::command]
pub async fn poll_health(state: State<'_, AppState>) -> Result<Vec<Device>, String> {
    let mut fleet = state.fleet.lock().await;
    fleet.poll_health().await;
    Ok(fleet.devices().into_iter().cloned().collect())
}

/// Restart OpenClaw on a specific device.
#[tauri::command]
pub async fn restart_device(serial: String, state: State<'_, AppState>) -> Result<String, String> {
    let fleet = state.fleet.lock().await;
    fleet.restart_device(&serial).await.map_err(|e| e.to_string())
}

/// Stop OpenClaw on a specific device.
#[tauri::command]
pub async fn stop_device(serial: String, state: State<'_, AppState>) -> Result<String, String> {
    let fleet = state.fleet.lock().await;
    fleet.stop_device(&serial).await.map_err(|e| e.to_string())
}

/// Restart OpenClaw on all Ready devices.
#[tauri::command]
pub async fn restart_all(state: State<'_, AppState>) -> Result<Vec<String>, String> {
    let fleet = state.fleet.lock().await;
    let serials = fleet.ready_serials();
    let mut results = Vec::new();
    for serial in &serials {
        match fleet.restart_device(serial).await {
            Ok(_) => results.push(format!("{}: restarted", serial)),
            Err(e) => results.push(format!("{}: {}", serial, e)),
        }
    }
    Ok(results)
}

/// Stop OpenClaw on all Ready devices.
#[tauri::command]
pub async fn stop_all(state: State<'_, AppState>) -> Result<Vec<String>, String> {
    let fleet = state.fleet.lock().await;
    let serials = fleet.ready_serials();
    let mut results = Vec::new();
    for serial in &serials {
        match fleet.stop_device(serial).await {
            Ok(_) => results.push(format!("{}: stopped", serial)),
            Err(e) => results.push(format!("{}: {}", serial, e)),
        }
    }
    Ok(results)
}

/// Get the WiFi IP address of a device.
#[tauri::command]
pub async fn get_device_ip(serial: String, state: State<'_, AppState>) -> Result<String, String> {
    let mut fleet = state.fleet.lock().await;
    fleet.get_device_ip(&serial).await.map_err(|e| e.to_string())
}

/// Enable WiFi ADB on a device. Requires the host machine's IP for subnet validation.
#[tauri::command]
pub async fn enable_wifi_adb(
    serial: String,
    host_ip: String,
    port: Option<u16>,
    state: State<'_, AppState>,
) -> Result<String, String> {
    let mut fleet = state.fleet.lock().await;
    fleet
        .enable_wifi_adb(&serial, &host_ip, port.unwrap_or(5555))
        .await
        .map_err(|e| e.to_string())
}

/// Open an interactive SSH terminal session on a device.
#[tauri::command]
pub async fn ssh_open(
    serial: String,
    host: String,
    port: Option<u16>,
    username: Option<String>,
    state: State<'_, AppState>,
    app: AppHandle,
) -> Result<SshSessionInfo, String> {
    let ssh_port = port.unwrap_or(8022);
    let user = username.unwrap_or_else(|| "root".into());

    let session = TerminalSession::open(
        &host,
        ssh_port,
        &user,
        &state.ssh_private_key,
        serial,
        app,
    )
    .await
    .map_err(|e| e.to_string())?;

    let info = SshSessionInfo {
        session_id: session.id.clone(),
        event_name: format!("ssh-output-{}", session.id),
    };

    state.terminals.add(session).await;
    Ok(info)
}

/// Write data to an SSH terminal session (user keystrokes).
#[tauri::command]
pub async fn ssh_write(
    session_id: String,
    data: Vec<u8>,
    state: State<'_, AppState>,
) -> Result<(), String> {
    state
        .terminals
        .write(&session_id, data)
        .await
        .map_err(|e| e.to_string())
}

/// Resize an SSH terminal session.
#[tauri::command]
pub async fn ssh_resize(
    session_id: String,
    cols: u32,
    rows: u32,
    state: State<'_, AppState>,
) -> Result<(), String> {
    state
        .terminals
        .resize(&session_id, cols, rows)
        .await
        .map_err(|e| e.to_string())
}

/// Close an SSH terminal session.
#[tauri::command]
pub async fn ssh_close(session_id: String, state: State<'_, AppState>) -> Result<(), String> {
    state.terminals.close(&session_id).await;
    Ok(())
}

/// Fetch the OpenClaw config file from a device via SSH.
#[tauri::command]
pub async fn fetch_config(
    serial: String,
    host: String,
    port: Option<u16>,
    username: Option<String>,
    config_path: Option<String>,
    state: State<'_, AppState>,
) -> Result<String, String> {
    let ssh_port = port.unwrap_or(8022);
    let user = username.unwrap_or_else(|| "root".into());
    let path = config_path.unwrap_or_else(|| "~/.openclaw/config.json".into());

    let output = state
        .ssh_pool
        .exec_on(&serial, &host, ssh_port, &user, &format!("cat {}", path))
        .await
        .map_err(|e| e.to_string())?;

    if !output.success() {
        return Err(format!(
            "Failed to read config (exit {}): {}",
            output.exit_code,
            output.stderr.trim()
        ));
    }

    Ok(output.stdout)
}

/// Save the OpenClaw config file to a device via SSH.
#[tauri::command]
pub async fn save_config(
    serial: String,
    host: String,
    port: Option<u16>,
    username: Option<String>,
    config_path: Option<String>,
    content: String,
    state: State<'_, AppState>,
) -> Result<(), String> {
    // Validate JSON before sending
    serde_json::from_str::<serde_json::Value>(&content)
        .map_err(|e| format!("Invalid JSON: {}", e))?;

    let ssh_port = port.unwrap_or(8022);
    let user = username.unwrap_or_else(|| "root".into());
    let path = config_path.unwrap_or_else(|| "~/.openclaw/config.json".into());

    // Escape single quotes in content for the shell command
    let escaped = content.replace('\'', "'\\''");
    let cmd = format!("printf '%s' '{}' > {}", escaped, path);

    let output = state
        .ssh_pool
        .exec_on(&serial, &host, ssh_port, &user, &cmd)
        .await
        .map_err(|e| e.to_string())?;

    if !output.success() {
        return Err(format!(
            "Failed to save config (exit {}): {}",
            output.exit_code,
            output.stderr.trim()
        ));
    }

    Ok(())
}

/// Export the current fleet configuration as a JSON string.
#[tauri::command]
pub async fn export_fleet_config(state: State<'_, AppState>) -> Result<String, String> {
    let fleet = state.fleet.lock().await;
    let devices: Vec<&Device> = fleet.devices();
    let config = FleetConfig::from_fleet(&devices);
    config.to_json().map_err(|e| e.to_string())
}

/// Import a fleet configuration from a JSON string.
/// Returns the parsed config for display.
#[tauri::command]
pub async fn import_fleet_config(json: String) -> Result<FleetConfig, String> {
    FleetConfig::from_json(&json).map_err(|e| format!("Invalid fleet config: {}", e))
}

/// Load application settings from disk.
#[tauri::command]
pub fn get_settings(state: State<'_, AppState>) -> Result<AppSettings, String> {
    settings::load_settings(&state.data_dir).map_err(|e| e.to_string())
}

/// Save application settings to disk.
#[tauri::command]
pub fn save_app_settings(settings_data: AppSettings, state: State<'_, AppState>) -> Result<(), String> {
    settings::save_settings(&state.data_dir, &settings_data).map_err(|e| e.to_string())
}

/// Returns a greeting — placeholder command for smoke testing.
#[tauri::command]
pub fn greet(name: &str) -> String {
    format!("Hello, {}! ClawHive is running.", name)
}
