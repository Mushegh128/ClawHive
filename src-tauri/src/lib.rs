mod adb;
mod fleet;
mod installer;
mod ipc;
mod ssh;

use std::sync::Arc;

use tokio::sync::Mutex;

use adb::RealAdbClient;
use fleet::FleetManager;
use ipc::{AppState, greet, list_devices};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // Try to find ADB; if not found, create a FleetManager with a dummy that will
    // return NotFound errors on poll (handled gracefully in the frontend).
    let adb_client: Arc<dyn adb::AdbClient> = match RealAdbClient::new(None) {
        Ok(client) => Arc::new(client),
        Err(_) => {
            // ADB not installed — we'll still start, but list_devices will report the error
            log::warn!("ADB binary not found. Device detection will not work until ADB is installed.");
            Arc::new(NoopAdbClient)
        }
    };

    let fleet_manager = FleetManager::new(adb_client);
    let app_state = AppState {
        fleet: Arc::new(Mutex::new(fleet_manager)),
    };

    tauri::Builder::default()
        .plugin(
            tauri_plugin_log::Builder::default()
                .level(log::LevelFilter::Info)
                .build(),
        )
        .manage(app_state)
        .invoke_handler(tauri::generate_handler![greet, list_devices])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

/// Fallback ADB client when the adb binary is not found.
struct NoopAdbClient;

#[async_trait::async_trait]
impl adb::AdbClient for NoopAdbClient {
    async fn list_devices(&self) -> Result<Vec<adb::RawDevice>, adb::AdbError> {
        Err(adb::AdbError::NotFound)
    }

    async fn shell(&self, _serial: &str, _cmd: &str) -> Result<String, adb::AdbError> {
        Err(adb::AdbError::NotFound)
    }

    async fn push(
        &self,
        _serial: &str,
        _local: &std::path::Path,
        _remote: &str,
    ) -> Result<(), adb::AdbError> {
        Err(adb::AdbError::NotFound)
    }
}
