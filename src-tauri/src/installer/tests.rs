#[cfg(test)]
mod tests {
    use std::path::Path;
    use std::sync::atomic::{AtomicBool, Ordering};
    use std::sync::Arc;

    use async_trait::async_trait;

    use crate::adb::{AdbClient, AdbError, DeviceStatus, RawDevice};
    use crate::installer::{InstallStep, Installer};

    // -- InstallStep unit tests --

    #[test]
    fn test_install_step_all_has_10_steps() {
        assert_eq!(InstallStep::all().len(), 10);
    }

    #[test]
    fn test_install_step_first_is_check_adb() {
        assert_eq!(InstallStep::all()[0], InstallStep::CheckAdb);
    }

    #[test]
    fn test_install_step_last_is_done() {
        assert_eq!(*InstallStep::all().last().unwrap(), InstallStep::Done);
    }

    #[test]
    fn test_install_step_next_chain() {
        let mut step = InstallStep::CheckAdb;
        let mut count = 1;
        while let Some(next) = step.next() {
            step = next;
            count += 1;
        }
        assert_eq!(count, InstallStep::total());
        assert_eq!(step, InstallStep::Done);
    }

    #[test]
    fn test_install_step_done_has_no_next() {
        assert_eq!(InstallStep::Done.next(), None);
    }

    #[test]
    fn test_install_step_labels_not_empty() {
        for step in InstallStep::all() {
            assert!(!step.label().is_empty());
        }
    }

    #[test]
    fn test_install_step_indices_monotonic() {
        let all = InstallStep::all();
        for i in 1..all.len() {
            assert!(all[i].index() > all[i - 1].index());
        }
    }

    // -- Mock ADB for installer tests --

    /// Mock ADB that simulates device state including Termux installation.
    /// Uses AtomicBool so `pm list packages` returns Termux after the install step runs.
    struct InstallerMockAdb {
        device_online: bool,
        arch: String,
        sdk_level: String,
        termux_installed: AtomicBool,
    }

    impl InstallerMockAdb {
        fn compatible() -> Self {
            Self {
                device_online: true,
                arch: "arm64-v8a".into(),
                sdk_level: "30".into(),
                termux_installed: AtomicBool::new(false),
            }
        }

        fn with_termux() -> Self {
            Self {
                termux_installed: AtomicBool::new(true),
                ..Self::compatible()
            }
        }
    }

    #[async_trait]
    impl AdbClient for InstallerMockAdb {
        async fn list_devices(&self) -> Result<Vec<RawDevice>, AdbError> {
            if self.device_online {
                Ok(vec![RawDevice {
                    serial: "TEST001".into(),
                    status: DeviceStatus::Online,
                }])
            } else {
                Ok(vec![])
            }
        }

        async fn shell(&self, _serial: &str, cmd: &str) -> Result<String, AdbError> {
            if cmd.contains("ro.product.cpu.abi") {
                Ok(self.arch.clone())
            } else if cmd.contains("ro.build.version.sdk") {
                Ok(self.sdk_level.clone())
            } else if cmd.contains("pm list packages com.termux") {
                if self.termux_installed.load(Ordering::SeqCst) {
                    Ok("package:com.termux".into())
                } else {
                    // Simulate: after being asked, Termux becomes "installed"
                    // (the install step will ask again to verify)
                    self.termux_installed.store(true, Ordering::SeqCst);
                    Ok("".into())
                }
            } else if cmd.contains("proot-distro")
                || cmd.contains("npm")
                || cmd.contains("openclaw")
            {
                Ok("OK".into())
            } else {
                Ok("".into())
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

    // -- Installer integration tests --

    #[tokio::test]
    async fn test_installer_check_adb_succeeds() {
        let mock = InstallerMockAdb::compatible();
        let mut installer = Installer::new(Arc::new(mock), "TEST001".into());
        let progress = installer.run_step().await.unwrap();
        assert_eq!(progress.step, InstallStep::CheckCompatibility);
        assert!(!progress.done);
    }

    #[tokio::test]
    async fn test_installer_check_adb_fails_when_device_offline() {
        let mock = InstallerMockAdb {
            device_online: false,
            ..InstallerMockAdb::compatible()
        };
        let mut installer = Installer::new(Arc::new(mock), "TEST001".into());
        let err = installer.run_step().await.unwrap_err();
        assert!(err.to_string().contains("not in AdbEnabled state"));
    }

    #[tokio::test]
    async fn test_installer_rejects_unsupported_arch() {
        let mock = InstallerMockAdb {
            arch: "armeabi-v7a".into(),
            ..InstallerMockAdb::compatible()
        };
        let mut installer = Installer::new(Arc::new(mock), "TEST001".into());
        installer.run_step().await.unwrap(); // CheckAdb
        let err = installer.run_step().await.unwrap_err();
        assert!(err.to_string().contains("arm64-v8a required"));
    }

    #[tokio::test]
    async fn test_installer_rejects_old_android() {
        let mock = InstallerMockAdb {
            sdk_level: "23".into(), // Android 6.0
            ..InstallerMockAdb::compatible()
        };
        let mut installer = Installer::new(Arc::new(mock), "TEST001".into());
        installer.run_step().await.unwrap(); // CheckAdb
        let err = installer.run_step().await.unwrap_err();
        assert!(err.to_string().contains("too old"));
    }

    #[tokio::test]
    async fn test_installer_skips_termux_install_when_present() {
        let mock = InstallerMockAdb::with_termux();
        let mut installer = Installer::new(Arc::new(mock), "TEST001".into());
        installer.set_api_key("test-key-123".into());

        let progress = installer.run_all().await.unwrap();
        assert!(progress.done);
        assert_eq!(progress.step, InstallStep::Done);
        assert_eq!(progress.percent, 100);
        assert!(progress.log.contains("Skipped"));
    }

    #[tokio::test]
    async fn test_installer_full_flow_without_termux() {
        let mock = InstallerMockAdb::compatible();
        let mut installer = Installer::new(Arc::new(mock), "TEST001".into());
        installer.set_api_key("test-key-456".into());

        let progress = installer.run_all().await.unwrap();
        assert!(progress.done);
        assert_eq!(progress.percent, 100);
    }

    #[tokio::test]
    async fn test_installer_fails_onboarding_without_api_key() {
        // Use with_termux to skip the Termux install steps
        let mock = InstallerMockAdb::with_termux();
        let mut installer = Installer::new(Arc::new(mock), "TEST001".into());
        // Don't set API key

        let err = installer.run_all().await.unwrap_err();
        assert!(err.to_string().contains("API key not provided"));
    }

    #[tokio::test]
    async fn test_installer_resume_from_step() {
        let mock = InstallerMockAdb::with_termux();
        let mut installer = Installer::new(Arc::new(mock), "TEST001".into());
        installer.set_api_key("test-key".into());

        installer.resume_from(InstallStep::SetupProot);
        assert_eq!(installer.current_step(), InstallStep::SetupProot);

        let progress = installer.run_all().await.unwrap();
        assert!(progress.done);
    }

    #[tokio::test]
    async fn test_installer_progress_percentage() {
        let mock = InstallerMockAdb::compatible();
        let mut installer = Installer::new(Arc::new(mock), "TEST001".into());

        let p = installer.run_step().await.unwrap();
        assert!(p.percent > 0);
        assert!(p.percent < 100);
    }
}
