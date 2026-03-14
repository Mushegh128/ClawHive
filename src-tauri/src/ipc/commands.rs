/// Tauri IPC commands exposed to the frontend.

use std::sync::Arc;

use tauri::State;
use tokio::sync::Mutex;

use crate::fleet::{Device, FleetManager};

/// Shared application state accessible from IPC commands.
pub struct AppState {
    /// The fleet manager, protected by async mutex.
    pub fleet: Arc<Mutex<FleetManager>>,
}

/// Poll ADB for devices and return the current device list.
#[tauri::command]
pub async fn list_devices(state: State<'_, AppState>) -> Result<Vec<Device>, String> {
    let mut fleet = state.fleet.lock().await;
    fleet.poll().await.map_err(|e| e.to_string())?;
    Ok(fleet.devices().into_iter().cloned().collect())
}

/// Returns a greeting — placeholder command for smoke testing.
#[tauri::command]
pub fn greet(name: &str) -> String {
    format!("Hello, {}! ClawHive is running.", name)
}
