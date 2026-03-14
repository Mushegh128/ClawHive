/// Fleet configuration import/export.

use serde::{Deserialize, Serialize};
use super::device::Device;

/// Serializable snapshot of a single device's configuration.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct DeviceConfig {
    /// ADB serial.
    pub serial: String,
    /// Human-readable model name.
    pub model: String,
    /// OpenClaw gateway port.
    pub openclaw_port: u16,
    /// SSH port on the device.
    pub ssh_port: u16,
    /// WiFi IP if known.
    pub wifi_ip: Option<String>,
}

/// Serializable fleet configuration for import/export.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct FleetConfig {
    /// Format version for forwards compatibility.
    pub version: u32,
    /// List of device configurations.
    pub devices: Vec<DeviceConfig>,
}

impl FleetConfig {
    /// Build a FleetConfig from a list of devices.
    pub fn from_fleet(devices: &[&Device]) -> Self {
        Self {
            version: 1,
            devices: devices
                .iter()
                .map(|d| DeviceConfig {
                    serial: d.serial.clone(),
                    model: d.model.clone(),
                    openclaw_port: d.openclaw_port,
                    ssh_port: d.ssh_port,
                    wifi_ip: d.wifi_ip.clone(),
                })
                .collect(),
        }
    }

    /// Serialize to JSON string.
    pub fn to_json(&self) -> Result<String, serde_json::Error> {
        serde_json::to_string_pretty(self)
    }

    /// Deserialize from JSON string.
    pub fn from_json(json: &str) -> Result<Self, serde_json::Error> {
        serde_json::from_str(json)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn make_device(serial: &str, model: &str) -> Device {
        let mut d = Device::new(serial.to_string());
        d.model = model.to_string();
        d.openclaw_port = 18789;
        d.ssh_port = 8022;
        d.wifi_ip = Some("192.168.1.100".into());
        d
    }

    #[test]
    fn test_fleet_config_from_fleet() {
        let d1 = make_device("DEV001", "Pixel 4");
        let d2 = make_device("DEV002", "Redmi Note");
        let config = FleetConfig::from_fleet(&[&d1, &d2]);

        assert_eq!(config.version, 1);
        assert_eq!(config.devices.len(), 2);
        assert_eq!(config.devices[0].serial, "DEV001");
        assert_eq!(config.devices[1].serial, "DEV002");
    }

    #[test]
    fn test_fleet_config_to_json_roundtrip() {
        let d = make_device("DEV001", "Pixel 4");
        let config = FleetConfig::from_fleet(&[&d]);
        let json = config.to_json().unwrap();
        let parsed = FleetConfig::from_json(&json).unwrap();
        assert_eq!(config, parsed);
    }

    #[test]
    fn test_fleet_config_from_json_invalid() {
        let result = FleetConfig::from_json("not json");
        assert!(result.is_err());
    }
}
