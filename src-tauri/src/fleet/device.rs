/// Device struct and state machine.

use serde::Serialize;

/// How the device is connected to the host.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub enum ConnectionMethod {
    /// Connected via USB cable (ADB over USB).
    Usb,
    /// Connected via WiFi (ADB over TCP/IP).
    Wifi,
}

/// Lifecycle state of a device.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(tag = "type", content = "message")]
pub enum DeviceState {
    /// USB plugged, ADB visible but status not yet verified.
    Connected,
    /// User hasn't accepted USB debugging prompt.
    Unauthorized,
    /// ADB debugging confirmed on.
    AdbEnabled,
    /// openclaw-termux setup is running.
    Installing,
    /// OpenClaw gateway is running.
    Ready,
    /// Something went wrong.
    Error(String),
    /// Was known, now disconnected.
    Offline,
}

/// A device in the fleet.
#[derive(Debug, Clone, Serialize)]
pub struct Device {
    /// ADB serial (e.g. "emulator-5554").
    pub serial: String,
    /// Human-readable model (e.g. "Xiaomi Redmi Note 8").
    pub model: String,
    /// Android version as a string (e.g. "12").
    pub android_version: String,
    /// CPU architecture (e.g. "arm64-v8a").
    pub arch: String,
    /// Current lifecycle state.
    pub state: DeviceState,
    /// IP address (set once SSH is available).
    pub ip: Option<String>,
    /// OpenClaw gateway port (default 18789).
    pub openclaw_port: u16,
    /// Battery percentage (0-100).
    pub battery_percent: Option<u8>,
    /// Whether the device is currently charging.
    pub is_charging: Option<bool>,
    /// Device temperature in Celsius.
    pub temperature_c: Option<f32>,
    /// CPU usage percentage (0-100).
    pub cpu_percent: Option<f32>,
    /// RAM usage in MB.
    pub ram_used_mb: Option<u32>,
    /// Total RAM in MB.
    pub ram_total_mb: Option<u32>,
    /// OpenClaw version string.
    pub openclaw_version: Option<String>,
    /// How the device is connected (USB or WiFi).
    pub connection_method: ConnectionMethod,
    /// WiFi IP address of the device (from `ip route`).
    pub wifi_ip: Option<String>,
    /// SSH port on the device (default 8022 for Termux).
    pub ssh_port: u16,
}

impl Device {
    /// Create a new device with minimal info.
    pub fn new(serial: String) -> Self {
        Self {
            serial,
            model: String::new(),
            android_version: String::new(),
            arch: String::new(),
            state: DeviceState::Connected,
            ip: None,
            openclaw_port: 18789,
            battery_percent: None,
            is_charging: None,
            temperature_c: None,
            cpu_percent: None,
            ram_used_mb: None,
            ram_total_mb: None,
            openclaw_version: None,
            connection_method: ConnectionMethod::Usb,
            wifi_ip: None,
            ssh_port: 8022,
        }
    }

    /// Transition to a new state, returning true if the transition is valid.
    pub fn transition_to(&mut self, new_state: DeviceState) -> bool {
        if self.is_valid_transition(&new_state) {
            self.state = new_state;
            true
        } else {
            false
        }
    }

    /// Check whether a transition from the current state to `target` is allowed.
    fn is_valid_transition(&self, target: &DeviceState) -> bool {
        use DeviceState::*;
        match (&self.state, target) {
            // Any state can go Offline (USB removed)
            (_, Offline) => true,
            // Any state can go to Error
            (_, Error(_)) => true,
            // From Offline, device can come back as Connected
            (Offline, Connected) => true,
            // Normal forward flow
            (Connected, AdbEnabled) => true,
            (Connected, Unauthorized) => true,
            (Unauthorized, AdbEnabled) => true,
            (AdbEnabled, Installing) => true,
            (AdbEnabled, Ready) => true, // already installed
            (Installing, Ready) => true,
            // Error recovery: can retry
            (Error(_), Installing) => true,
            (Error(_), AdbEnabled) => true,
            (Error(_), Connected) => true,
            // Everything else is invalid
            _ => false,
        }
    }
}
