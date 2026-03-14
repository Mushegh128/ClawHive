mod adb;
mod fleet;
mod installer;
mod ipc;
mod settings;
mod ssh;

use std::collections::HashMap;
use std::sync::Arc;

use tokio::sync::Mutex;

use adb::RealAdbClient;
use fleet::FleetManager;
use ipc::{
    AppState, enable_wifi_adb, export_fleet_config, fetch_config, get_device_ip,
    get_install_status, get_settings, greet, import_fleet_config, list_devices, poll_health,
    restart_all, restart_device, save_app_settings, save_config, ssh_close, ssh_open, ssh_resize,
    ssh_write, start_install, stop_all, stop_device,
};
use ssh::{MemoryKeyStore, RealSshExecutor, SshPool, TerminalManager};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // Try to find ADB; if not found, create a FleetManager with a dummy that will
    // return NotFound errors on poll (handled gracefully in the frontend).
    let adb_client: Arc<dyn adb::AdbClient> = match RealAdbClient::new(None) {
        Ok(client) => Arc::new(client),
        Err(_) => {
            log::warn!("ADB binary not found. Device detection will not work until ADB is installed.");
            Arc::new(NoopAdbClient)
        }
    };

    // Initialize SSH subsystem: generate or load keys, create pool.
    let key_store = MemoryKeyStore::new();
    let private_key = match ssh::keys::KeyStore::load_private_key(&key_store) {
        Ok(Some(key)) => key,
        _ => {
            match ssh::generate_keypair() {
                Ok((priv_key, pub_key)) => {
                    log::info!("Generated new SSH keypair. Public key: {}", pub_key);
                    let _ = ssh::keys::KeyStore::store_private_key(&key_store, &priv_key);
                    priv_key
                }
                Err(e) => {
                    log::warn!("Failed to generate SSH keypair: {}. SSH features will not work.", e);
                    String::new()
                }
            }
        }
    };

    let ssh_executor: Arc<dyn ssh::SshExecutor> = Arc::new(RealSshExecutor::new());
    let ssh_pool = Arc::new(SshPool::new(ssh_executor, private_key.clone()));

    // Resolve app data directory for persistent settings storage.
    let data_dir = dirs::data_dir()
        .unwrap_or_else(|| std::path::PathBuf::from("."))
        .join("com.antigraviti.clawhive");

    let fleet_manager = FleetManager::new(adb_client.clone());
    let app_state = AppState {
        fleet: Arc::new(Mutex::new(fleet_manager)),
        adb: adb_client,
        installers: Arc::new(Mutex::new(HashMap::new())),
        ssh_pool,
        terminals: Arc::new(TerminalManager::new()),
        ssh_private_key: private_key,
        data_dir,
    };

    tauri::Builder::default()
        .plugin(
            tauri_plugin_log::Builder::default()
                .level(log::LevelFilter::Info)
                .build(),
        )
        .manage(app_state)
        .invoke_handler(tauri::generate_handler![
            greet,
            list_devices,
            start_install,
            get_install_status,
            poll_health,
            restart_device,
            stop_device,
            restart_all,
            stop_all,
            get_device_ip,
            enable_wifi_adb,
            ssh_open,
            ssh_write,
            ssh_resize,
            ssh_close,
            fetch_config,
            save_config,
            export_fleet_config,
            import_fleet_config,
            get_settings,
            save_app_settings
        ])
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

    async fn tcpip(&self, _serial: &str, _port: u16) -> Result<String, adb::AdbError> {
        Err(adb::AdbError::NotFound)
    }

    async fn connect_ip(&self, _host: &str, _port: u16) -> Result<String, adb::AdbError> {
        Err(adb::AdbError::NotFound)
    }

    async fn forward(
        &self,
        _serial: &str,
        _local_port: u16,
        _remote_port: u16,
    ) -> Result<(), adb::AdbError> {
        Err(adb::AdbError::NotFound)
    }
}
