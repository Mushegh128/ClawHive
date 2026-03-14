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
}
