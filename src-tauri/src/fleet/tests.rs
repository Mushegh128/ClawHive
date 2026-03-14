#[cfg(test)]
mod tests {
    use std::path::Path;
    use std::sync::Arc;

    use async_trait::async_trait;

    use crate::adb::{AdbClient, AdbError, DeviceStatus, RawDevice};
    use crate::fleet::device::{Device, DeviceState};
    use crate::fleet::manager::FleetManager;

    // -- Device state machine tests --

    #[test]
    fn test_device_new_starts_as_connected() {
        let d = Device::new("DEV001".into());
        assert_eq!(d.state, DeviceState::Connected);
        assert_eq!(d.openclaw_port, 18789);
    }

    #[test]
    fn test_device_transition_connected_to_adb_enabled() {
        let mut d = Device::new("DEV001".into());
        assert!(d.transition_to(DeviceState::AdbEnabled));
        assert_eq!(d.state, DeviceState::AdbEnabled);
    }

    #[test]
    fn test_device_transition_connected_to_unauthorized() {
        let mut d = Device::new("DEV001".into());
        assert!(d.transition_to(DeviceState::Unauthorized));
        assert_eq!(d.state, DeviceState::Unauthorized);
    }

    #[test]
    fn test_device_transition_unauthorized_to_adb_enabled() {
        let mut d = Device::new("DEV001".into());
        d.transition_to(DeviceState::Unauthorized);
        assert!(d.transition_to(DeviceState::AdbEnabled));
        assert_eq!(d.state, DeviceState::AdbEnabled);
    }

    #[test]
    fn test_device_transition_adb_enabled_to_installing() {
        let mut d = Device::new("DEV001".into());
        d.transition_to(DeviceState::AdbEnabled);
        assert!(d.transition_to(DeviceState::Installing));
        assert_eq!(d.state, DeviceState::Installing);
    }

    #[test]
    fn test_device_transition_adb_enabled_to_ready_skips_install() {
        let mut d = Device::new("DEV001".into());
        d.transition_to(DeviceState::AdbEnabled);
        assert!(d.transition_to(DeviceState::Ready));
        assert_eq!(d.state, DeviceState::Ready);
    }

    #[test]
    fn test_device_transition_installing_to_ready() {
        let mut d = Device::new("DEV001".into());
        d.transition_to(DeviceState::AdbEnabled);
        d.transition_to(DeviceState::Installing);
        assert!(d.transition_to(DeviceState::Ready));
        assert_eq!(d.state, DeviceState::Ready);
    }

    #[test]
    fn test_device_transition_any_to_offline() {
        for initial in [
            DeviceState::Connected,
            DeviceState::AdbEnabled,
            DeviceState::Installing,
            DeviceState::Ready,
        ] {
            let mut d = Device::new("DEV001".into());
            d.state = initial;
            assert!(d.transition_to(DeviceState::Offline));
            assert_eq!(d.state, DeviceState::Offline);
        }
    }

    #[test]
    fn test_device_transition_any_to_error() {
        for initial in [
            DeviceState::Connected,
            DeviceState::AdbEnabled,
            DeviceState::Installing,
            DeviceState::Ready,
        ] {
            let mut d = Device::new("DEV001".into());
            d.state = initial;
            assert!(d.transition_to(DeviceState::Error("test error".into())));
        }
    }

    #[test]
    fn test_device_transition_error_to_installing_recovery() {
        let mut d = Device::new("DEV001".into());
        d.state = DeviceState::Error("install failed".into());
        assert!(d.transition_to(DeviceState::Installing));
    }

    #[test]
    fn test_device_transition_offline_to_connected() {
        let mut d = Device::new("DEV001".into());
        d.state = DeviceState::Offline;
        assert!(d.transition_to(DeviceState::Connected));
    }

    #[test]
    fn test_device_invalid_transition_connected_to_ready() {
        let mut d = Device::new("DEV001".into());
        assert!(!d.transition_to(DeviceState::Ready));
        assert_eq!(d.state, DeviceState::Connected);
    }

    #[test]
    fn test_device_invalid_transition_connected_to_installing() {
        let mut d = Device::new("DEV001".into());
        assert!(!d.transition_to(DeviceState::Installing));
        assert_eq!(d.state, DeviceState::Connected);
    }

    #[test]
    fn test_device_invalid_transition_ready_to_installing() {
        let mut d = Device::new("DEV001".into());
        d.state = DeviceState::Ready;
        assert!(!d.transition_to(DeviceState::Installing));
        assert_eq!(d.state, DeviceState::Ready);
    }

    // -- FleetManager tests with mock ADB --

    /// Simple mock that returns a fixed list of devices.
    struct MockAdb {
        devices: Vec<RawDevice>,
        model: String,
        android_version: String,
        arch: String,
    }

    impl MockAdb {
        fn with_devices(devices: Vec<RawDevice>) -> Self {
            Self {
                devices,
                model: "Test Phone".into(),
                android_version: "12".into(),
                arch: "arm64-v8a".into(),
            }
        }
    }

    #[async_trait]
    impl AdbClient for MockAdb {
        async fn list_devices(&self) -> Result<Vec<RawDevice>, AdbError> {
            Ok(self.devices.clone())
        }

        async fn shell(&self, _serial: &str, cmd: &str) -> Result<String, AdbError> {
            if cmd.contains("ro.product.model") {
                Ok(self.model.clone())
            } else if cmd.contains("ro.build.version.release") {
                Ok(self.android_version.clone())
            } else if cmd.contains("ro.product.cpu.abi") {
                Ok(self.arch.clone())
            } else if cmd.contains("/sys/class/power_supply/battery/capacity") {
                Ok("85".into())
            } else if cmd.contains("/sys/class/power_supply/battery/status") {
                Ok("Charging".into())
            } else if cmd.contains("/sys/class/thermal/thermal_zone0/temp") {
                Ok("35000".into())
            } else if cmd.contains("/proc/meminfo") {
                Ok("MemTotal:        3906292 kB\nMemFree:          500000 kB\nMemAvailable:    1953146 kB\n".into())
            } else if cmd.contains("/proc/stat") {
                Ok("cpu  10000 500 3000 86500 0 0 0 0 0 0\n".into())
            } else if cmd.contains("pkill") || cmd.contains("openclaw") {
                Ok("OK".into())
            } else if cmd.contains("ip route") {
                Ok("192.168.1.0/24 dev wlan0 proto kernel scope link src 192.168.1.105".into())
            } else {
                Ok(String::new())
            }
        }

        async fn push(
            &self,
            _serial: &str,
            _local: &Path,
            _remote: &str,
        ) -> Result<(), AdbError> {
            Ok(())
        }

        async fn tcpip(&self, _serial: &str, _port: u16) -> Result<String, AdbError> {
            Ok("restarting in TCP mode port: 5555".into())
        }

        async fn connect_ip(&self, host: &str, port: u16) -> Result<String, AdbError> {
            Ok(format!("connected to {}:{}", host, port))
        }

        async fn forward(
            &self,
            _serial: &str,
            _local_port: u16,
            _remote_port: u16,
        ) -> Result<(), AdbError> {
            Ok(())
        }
    }

    #[tokio::test]
    async fn test_fleet_manager_detects_new_device() {
        let mock = MockAdb::with_devices(vec![RawDevice {
            serial: "emulator-5554".into(),
            status: DeviceStatus::Online,
        }]);

        let mut manager = FleetManager::new(Arc::new(mock));
        manager.poll().await.unwrap();

        assert_eq!(manager.device_count(), 1);
        let dev = manager.get_device("emulator-5554").unwrap();
        assert_eq!(dev.state, DeviceState::AdbEnabled);
        assert_eq!(dev.model, "Test Phone");
        assert_eq!(dev.android_version, "12");
        assert_eq!(dev.arch, "arm64-v8a");
    }

    #[tokio::test]
    async fn test_fleet_manager_handles_unauthorized_device() {
        let mock = MockAdb::with_devices(vec![RawDevice {
            serial: "UNAUTH001".into(),
            status: DeviceStatus::Unauthorized,
        }]);

        let mut manager = FleetManager::new(Arc::new(mock));
        manager.poll().await.unwrap();

        assert_eq!(manager.device_count(), 1);
        assert_eq!(
            manager.get_device("UNAUTH001").unwrap().state,
            DeviceState::Unauthorized
        );
    }

    #[tokio::test]
    async fn test_fleet_manager_multiple_devices() {
        let mock = MockAdb::with_devices(vec![
            RawDevice {
                serial: "DEV001".into(),
                status: DeviceStatus::Online,
            },
            RawDevice {
                serial: "DEV002".into(),
                status: DeviceStatus::Online,
            },
            RawDevice {
                serial: "DEV003".into(),
                status: DeviceStatus::Offline,
            },
        ]);

        let mut manager = FleetManager::new(Arc::new(mock));
        manager.poll().await.unwrap();

        assert_eq!(manager.device_count(), 3);
        assert_eq!(
            manager.get_device("DEV001").unwrap().state,
            DeviceState::AdbEnabled
        );
        assert_eq!(
            manager.get_device("DEV002").unwrap().state,
            DeviceState::AdbEnabled
        );
        assert_eq!(
            manager.get_device("DEV003").unwrap().state,
            DeviceState::Offline
        );
    }

    // -- Health monitoring tests --

    #[tokio::test]
    async fn test_fleet_manager_poll_health_updates_stats() {
        let mock = MockAdb::with_devices(vec![RawDevice {
            serial: "DEV001".into(),
            status: DeviceStatus::Online,
        }]);

        let mut manager = FleetManager::new(Arc::new(mock));
        manager.poll().await.unwrap();
        // Device is AdbEnabled — health poll should work
        manager.poll_health().await;

        let dev = manager.get_device("DEV001").unwrap();
        assert_eq!(dev.battery_percent, Some(85));
        assert_eq!(dev.is_charging, Some(true));
        assert_eq!(dev.temperature_c, Some(35.0));
        assert_eq!(dev.ram_total_mb, Some(3906292 / 1024));
        assert_eq!(dev.ram_used_mb, Some((3906292 - 1953146) / 1024));
        assert!(dev.cpu_percent.is_some());
    }

    #[test]
    fn test_parse_meminfo_kb() {
        use crate::fleet::manager::parse_meminfo_kb;
        assert_eq!(parse_meminfo_kb("MemTotal:        3906292 kB"), Some(3906292));
        assert_eq!(parse_meminfo_kb("MemAvailable:    1953146 kB"), Some(1953146));
        assert_eq!(parse_meminfo_kb("invalid"), None);
    }

    #[test]
    fn test_parse_cpu_stat() {
        use crate::fleet::manager::parse_cpu_stat;
        // cpu  10000 500 3000 86500 → total=100000, busy=13500 → 13.5%
        let pct = parse_cpu_stat("cpu  10000 500 3000 86500 0 0 0 0 0 0").unwrap();
        assert!((pct - 13.5).abs() < 0.1);

        assert_eq!(parse_cpu_stat("not a stat line"), None);
        assert_eq!(parse_cpu_stat(""), None);
    }

    #[tokio::test]
    async fn test_fleet_manager_set_device_state() {
        let mock = MockAdb::with_devices(vec![RawDevice {
            serial: "DEV001".into(),
            status: DeviceStatus::Online,
        }]);
        let mut manager = FleetManager::new(Arc::new(mock));
        manager.poll().await.unwrap();

        manager.set_device_state("DEV001", DeviceState::Ready);
        assert_eq!(manager.get_device("DEV001").unwrap().state, DeviceState::Ready);
    }

    #[tokio::test]
    async fn test_fleet_manager_ready_serials() {
        let mock = MockAdb::with_devices(vec![
            RawDevice { serial: "DEV001".into(), status: DeviceStatus::Online },
            RawDevice { serial: "DEV002".into(), status: DeviceStatus::Online },
        ]);
        let mut manager = FleetManager::new(Arc::new(mock));
        manager.poll().await.unwrap();

        // Both are AdbEnabled, not Ready
        assert!(manager.ready_serials().is_empty());

        manager.set_device_state("DEV001", DeviceState::Ready);
        let serials = manager.ready_serials();
        assert_eq!(serials.len(), 1);
        assert!(serials.contains(&"DEV001".to_string()));
    }

    #[tokio::test]
    async fn test_fleet_manager_restart_device() {
        let mock = MockAdb::with_devices(vec![RawDevice {
            serial: "DEV001".into(),
            status: DeviceStatus::Online,
        }]);
        let mut manager = FleetManager::new(Arc::new(mock));
        manager.poll().await.unwrap();

        let result = manager.restart_device("DEV001").await;
        assert!(result.is_ok());
    }

    #[tokio::test]
    async fn test_fleet_manager_stop_device() {
        let mock = MockAdb::with_devices(vec![RawDevice {
            serial: "DEV001".into(),
            status: DeviceStatus::Online,
        }]);
        let mut manager = FleetManager::new(Arc::new(mock));
        manager.poll().await.unwrap();

        let result = manager.stop_device("DEV001").await;
        assert!(result.is_ok());
    }

    // -- Network / WiFi ADB tests --

    #[tokio::test]
    async fn test_fleet_manager_get_device_ip() {
        let mock = MockAdb::with_devices(vec![RawDevice {
            serial: "DEV001".into(),
            status: DeviceStatus::Online,
        }]);
        let mut manager = FleetManager::new(Arc::new(mock));
        manager.poll().await.unwrap();

        let ip = manager.get_device_ip("DEV001").await.unwrap();
        assert_eq!(ip, "192.168.1.105");
        // Should also be stored on the device
        assert_eq!(
            manager.get_device("DEV001").unwrap().wifi_ip,
            Some("192.168.1.105".into())
        );
    }

    #[tokio::test]
    async fn test_fleet_manager_enable_wifi_adb_same_subnet() {
        use crate::fleet::device::ConnectionMethod;

        let mock = MockAdb::with_devices(vec![RawDevice {
            serial: "DEV001".into(),
            status: DeviceStatus::Online,
        }]);
        let mut manager = FleetManager::new(Arc::new(mock));
        manager.poll().await.unwrap();

        // Host is on the same /24 subnet as mock device (192.168.1.x)
        let result = manager.enable_wifi_adb("DEV001", "192.168.1.50", 5555).await;
        assert!(result.is_ok());
        assert_eq!(
            manager.get_device("DEV001").unwrap().connection_method,
            ConnectionMethod::Wifi
        );
    }

    #[tokio::test]
    async fn test_fleet_manager_enable_wifi_adb_different_subnet_fails() {
        let mock = MockAdb::with_devices(vec![RawDevice {
            serial: "DEV001".into(),
            status: DeviceStatus::Online,
        }]);
        let mut manager = FleetManager::new(Arc::new(mock));
        manager.poll().await.unwrap();

        // Host is on a different subnet
        let result = manager.enable_wifi_adb("DEV001", "10.0.0.50", 5555).await;
        assert!(result.is_err());
        let err = result.unwrap_err().to_string();
        assert!(err.contains("not on the same /24 subnet"));
    }

    #[test]
    fn test_device_new_defaults_usb_connection() {
        use crate::fleet::device::ConnectionMethod;

        let d = Device::new("DEV001".into());
        assert_eq!(d.connection_method, ConnectionMethod::Usb);
        assert_eq!(d.wifi_ip, None);
        assert_eq!(d.ssh_port, 8022);
    }
}
