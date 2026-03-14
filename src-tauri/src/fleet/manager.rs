/// FleetManager — holds all known devices and drives state transitions.

use std::collections::HashMap;
use std::sync::Arc;

use crate::adb::{AdbClient, AdbError, DeviceStatus, RawDevice};
use crate::adb::network::{are_same_subnet, parse_device_ip};
use super::device::{ConnectionMethod, Device, DeviceState};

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

    /// Fetch health stats (battery, CPU, RAM, temperature) for all Ready devices.
    pub async fn poll_health(&mut self) {
        let serials: Vec<String> = self
            .devices
            .iter()
            .filter(|(_, d)| d.state == DeviceState::Ready || d.state == DeviceState::AdbEnabled)
            .map(|(s, _)| s.clone())
            .collect();

        for serial in serials {
            self.fetch_health_stats(&serial).await;
        }
    }

    /// Fetch health stats for a single device.
    async fn fetch_health_stats(&mut self, serial: &str) {
        let adb = self.adb.clone();

        // Battery
        if let Ok(output) = adb.shell(serial, "cat /sys/class/power_supply/battery/capacity").await {
            if let Ok(val) = output.trim().parse::<u8>() {
                if let Some(device) = self.devices.get_mut(serial) {
                    device.battery_percent = Some(val);
                }
            }
        }

        // Charging status
        if let Ok(output) = adb.shell(serial, "cat /sys/class/power_supply/battery/status").await {
            if let Some(device) = self.devices.get_mut(serial) {
                device.is_charging = Some(output.trim() == "Charging" || output.trim() == "Full");
            }
        }

        // Temperature
        if let Ok(output) = adb.shell(serial, "cat /sys/class/thermal/thermal_zone0/temp").await {
            if let Ok(val) = output.trim().parse::<f32>() {
                if let Some(device) = self.devices.get_mut(serial) {
                    // Kernel reports in millidegrees
                    device.temperature_c = Some(val / 1000.0);
                }
            }
        }

        // RAM via /proc/meminfo
        if let Ok(output) = adb.shell(serial, "cat /proc/meminfo").await {
            let mut total: Option<u32> = None;
            let mut available: Option<u32> = None;
            for line in output.lines() {
                if line.starts_with("MemTotal:") {
                    total = parse_meminfo_kb(line);
                } else if line.starts_with("MemAvailable:") {
                    available = parse_meminfo_kb(line);
                }
            }
            if let (Some(t), Some(a)) = (total, available) {
                if let Some(device) = self.devices.get_mut(serial) {
                    device.ram_total_mb = Some(t / 1024);
                    device.ram_used_mb = Some((t - a) / 1024);
                }
            }
        }

        // CPU via /proc/stat (simplified: idle ratio from first line)
        if let Ok(output) = adb.shell(serial, "cat /proc/stat").await {
            if let Some(line) = output.lines().next() {
                if let Some(cpu_pct) = parse_cpu_stat(line) {
                    if let Some(device) = self.devices.get_mut(serial) {
                        device.cpu_percent = Some(cpu_pct);
                    }
                }
            }
        }
    }

    /// Restart OpenClaw on a device via ADB shell.
    pub async fn restart_device(&self, serial: &str) -> Result<String, AdbError> {
        self.adb.shell(
            serial,
            "run-as com.termux files/usr/bin/bash -c 'proot-distro login debian -- bash -c \"pkill -f openclaw; openclaw start &\"' 2>&1",
        ).await
    }

    /// Stop OpenClaw on a device via ADB shell.
    pub async fn stop_device(&self, serial: &str) -> Result<String, AdbError> {
        self.adb.shell(
            serial,
            "run-as com.termux files/usr/bin/bash -c 'proot-distro login debian -- bash -c \"pkill -f openclaw\"' 2>&1",
        ).await
    }

    /// Get the WiFi IP address of a device by running `ip route` over ADB shell.
    pub async fn get_device_ip(&mut self, serial: &str) -> Result<String, AdbError> {
        let output = self.adb.shell(serial, "ip route").await?;
        let ip = parse_device_ip(&output).ok_or_else(|| {
            AdbError::CommandFailed("Could not determine device WiFi IP from ip route".into())
        })?;
        if let Some(device) = self.devices.get_mut(serial) {
            device.wifi_ip = Some(ip.clone());
        }
        Ok(ip)
    }

    /// Enable WiFi ADB on a device: switch to TCP/IP mode, then connect over WiFi.
    ///
    /// `host_ip` is the IP of this machine, used for subnet validation.
    pub async fn enable_wifi_adb(
        &mut self,
        serial: &str,
        host_ip: &str,
        port: u16,
    ) -> Result<String, AdbError> {
        // First get the device's WiFi IP
        let device_ip = self.get_device_ip(serial).await?;

        // Validate same subnet
        if !are_same_subnet(&device_ip, host_ip) {
            return Err(AdbError::CommandFailed(format!(
                "Device {} and host {} are not on the same /24 subnet",
                device_ip, host_ip
            )));
        }

        // Switch device to TCP/IP mode
        self.adb.tcpip(serial, port).await?;

        // Connect via WiFi
        let result = self.adb.connect_ip(&device_ip, port).await?;

        // Update device connection method
        if let Some(device) = self.devices.get_mut(serial) {
            device.connection_method = ConnectionMethod::Wifi;
        }

        Ok(result)
    }

    /// Get list of serials for devices in Ready state.
    pub fn ready_serials(&self) -> Vec<String> {
        self.devices
            .iter()
            .filter(|(_, d)| d.state == DeviceState::Ready)
            .map(|(s, _)| s.clone())
            .collect()
    }
}

/// Parse a /proc/meminfo line like "MemTotal:        3906292 kB" → kilobytes.
pub(crate) fn parse_meminfo_kb(line: &str) -> Option<u32> {
    line.split_whitespace()
        .nth(1)?
        .parse::<u32>()
        .ok()
}

/// Parse the first line of /proc/stat → approximate CPU usage percentage.
/// Format: "cpu  user nice system idle iowait irq softirq ..."
pub(crate) fn parse_cpu_stat(line: &str) -> Option<f32> {
    let parts: Vec<&str> = line.split_whitespace().collect();
    if parts.len() < 5 || parts[0] != "cpu" {
        return None;
    }
    let user: f64 = parts[1].parse().ok()?;
    let nice: f64 = parts[2].parse().ok()?;
    let system: f64 = parts[3].parse().ok()?;
    let idle: f64 = parts[4].parse().ok()?;
    let total = user + nice + system + idle;
    if total == 0.0 {
        return None;
    }
    Some(((total - idle) / total * 100.0) as f32)
}
