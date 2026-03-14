/// Core ADB types and the mockable `AdbClient` trait.

use std::path::Path;

use async_trait::async_trait;
#[cfg(test)]
use mockall::automock;

use super::error::AdbError;

/// Status of a device as reported by `adb devices`.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum DeviceStatus {
    /// Device is online and ready for commands.
    Online,
    /// Device is connected but not responding.
    Offline,
    /// USB debugging prompt not accepted.
    Unauthorized,
    /// Any other status string we don't recognise.
    Unknown,
}

/// A raw device entry parsed from `adb devices -l`.
#[derive(Debug, Clone)]
pub struct RawDevice {
    /// ADB serial (e.g. "emulator-5554", "R3CN10ABCDE").
    pub serial: String,
    /// Status parsed from the device line.
    pub status: DeviceStatus,
}

/// Trait abstracting ADB binary interaction.
/// Using a trait makes every consumer testable via `MockAdbClient`.
#[cfg_attr(test, automock)]
#[async_trait]
pub trait AdbClient: Send + Sync {
    /// List all connected devices.
    async fn list_devices(&self) -> Result<Vec<RawDevice>, AdbError>;

    /// Run `adb -s <serial> shell <cmd>` and return stdout.
    async fn shell(&self, serial: &str, cmd: &str) -> Result<String, AdbError>;

    /// Push a local file to the device.
    async fn push(&self, serial: &str, local: &Path, remote: &str) -> Result<(), AdbError>;

    /// Switch a device to TCP/IP mode on the given port.
    async fn tcpip(&self, serial: &str, port: u16) -> Result<String, AdbError>;

    /// Connect to a device over TCP/IP.
    async fn connect_ip(&self, host: &str, port: u16) -> Result<String, AdbError>;

    /// Forward a local TCP port to a remote port on the device.
    async fn forward(&self, serial: &str, local_port: u16, remote_port: u16) -> Result<(), AdbError>;
}

/// Parse the text output of `adb devices -l` into a vec of `RawDevice`.
pub fn parse_adb_devices(output: &str) -> Vec<RawDevice> {
    output
        .lines()
        .skip(1) // skip "List of devices attached"
        .filter(|l| !l.trim().is_empty())
        .filter_map(|l| {
            let mut parts = l.splitn(2, '\t');
            let serial = parts.next()?.trim().to_string();
            if serial.is_empty() {
                return None;
            }
            let rest = parts.next().unwrap_or("").trim();
            let status = if rest.starts_with("device") {
                DeviceStatus::Online
            } else if rest.starts_with("offline") {
                DeviceStatus::Offline
            } else if rest.starts_with("unauthorized") {
                DeviceStatus::Unauthorized
            } else {
                DeviceStatus::Unknown
            };
            Some(RawDevice { serial, status })
        })
        .collect()
}
