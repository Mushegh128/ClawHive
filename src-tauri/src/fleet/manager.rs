/// FleetManager — holds all known devices and drives state transitions.

use std::collections::HashMap;
use std::sync::Arc;

use crate::adb::{AdbClient, AdbError, DeviceStatus, RawDevice};
use super::device::{Device, DeviceState};

/// Manages the fleet of connected Android devices.
pub struct FleetManager {
    /// ADB client for communicating with devices.
    adb: Arc<dyn AdbClient>,
    /// Known devices keyed by ADB serial.
    devices: HashMap<String, Device>,
}

impl FleetManager {
    /// Create a new FleetManager with the given ADB client.
    pub fn new(adb: Arc<dyn AdbClient>) -> Self {
        Self {
            adb,
            devices: HashMap::new(),
        }
    }

    /// Poll ADB for devices and reconcile with known state.
    pub async fn poll(&mut self) -> Result<(), AdbError> {
        let raw_devices = self.adb.list_devices().await?;
        let seen_serials: Vec<String> = raw_devices.iter().map(|d| d.serial.clone()).collect();

        // Mark missing devices as Offline
        for (serial, device) in self.devices.iter_mut() {
            if !seen_serials.contains(serial) && device.state != DeviceState::Offline {
                device.transition_to(DeviceState::Offline);
            }
        }

        // Process each detected device
        for raw in raw_devices {
            self.reconcile_device(raw).await?;
        }

        Ok(())
    }

    /// Reconcile a single raw device with our known state.
    async fn reconcile_device(&mut self, raw: RawDevice) -> Result<(), AdbError> {
        let serial = raw.serial.clone();

        if let Some(device) = self.devices.get_mut(&serial) {
            // Existing device — update based on ADB status
            match raw.status {
                DeviceStatus::Online => {
                    if device.state == DeviceState::Offline
                        || device.state == DeviceState::Connected
                    {
                        device.transition_to(DeviceState::AdbEnabled);
                    }
                }
                DeviceStatus::Offline => {
                    device.transition_to(DeviceState::Offline);
                }
                DeviceStatus::Unauthorized => {
                    device.transition_to(DeviceState::Unauthorized);
                }
                DeviceStatus::Unknown => {}
            }
        } else {
            // New device — add it
            let mut device = Device::new(serial.clone());
            match raw.status {
                DeviceStatus::Online => {
                    device.transition_to(DeviceState::AdbEnabled);
                    // Fetch device info
                    self.fetch_device_info(&mut device).await;
                }
                DeviceStatus::Unauthorized => {
                    device.state = DeviceState::Unauthorized;
                }
                DeviceStatus::Offline => {
                    device.state = DeviceState::Offline;
                }
                DeviceStatus::Unknown => {}
            }
            self.devices.insert(serial, device);
        }

        Ok(())
    }

    /// Fetch model, android version, and architecture from a device.
    async fn fetch_device_info(&self, device: &mut Device) {
        if let Ok(model) = self.adb.shell(&device.serial, "getprop ro.product.model").await {
            device.model = model;
        }
        if let Ok(version) = self
            .adb
            .shell(&device.serial, "getprop ro.build.version.release")
            .await
        {
            device.android_version = version;
        }
        if let Ok(arch) = self
            .adb
            .shell(&device.serial, "getprop ro.product.cpu.abi")
            .await
        {
            device.arch = arch;
        }
    }

    /// Get a snapshot of all known devices.
    pub fn devices(&self) -> Vec<&Device> {
        self.devices.values().collect()
    }

    /// Get a single device by serial.
    pub fn get_device(&self, serial: &str) -> Option<&Device> {
        self.devices.get(serial)
    }

    /// Get the number of known devices.
    pub fn device_count(&self) -> usize {
        self.devices.len()
    }

    /// Set the state of a device by serial (used by installer on completion).
    pub fn set_device_state(&mut self, serial: &str, state: DeviceState) {
        if let Some(device) = self.devices.get_mut(serial) {
            device.state = state;
        }
    }
}
