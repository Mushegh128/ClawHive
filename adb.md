# ClawHive — ADB module

## What this skill covers

Building the ADB layer in Rust: detecting phones, running shell commands, parsing output, mocking for tests.

## Key patterns

### Always use a trait for ADB client

```rust
// src-tauri/src/adb/mod.rs
#[async_trait]
pub trait AdbClient: Send + Sync {
    async fn list_devices(&self) -> Result<Vec<RawDevice>>;
    async fn shell(&self, serial: &str, cmd: &str) -> Result<String>;
    async fn push(&self, serial: &str, local: &Path, remote: &str) -> Result<()>;
}
```

This makes every function that uses ADB testable without a real phone.

### Parse adb devices output defensively

```rust
// Example output:
// List of devices attached
// emulator-5554   device product:sdk_gphone64_x86_64 model:sdk_gphone64_x86_64
// R3CN10ABCDE     offline
// XYZA1234        unauthorized    ← user hasn't accepted USB debugging prompt

pub fn parse_adb_devices(output: &str) -> Vec<RawDevice> {
    output
        .lines()
        .skip(1) // skip "List of devices attached"
        .filter(|l| !l.trim().is_empty())
        .filter_map(|l| {
            let mut parts = l.splitn(2, '\t');
            let serial = parts.next()?.trim().to_string();
            let rest = parts.next().unwrap_or("").trim();
            let state = if rest.starts_with("device") {
                DeviceStatus::Online
            } else if rest.starts_with("offline") {
                DeviceStatus::Offline
            } else if rest.starts_with("unauthorized") {
                DeviceStatus::Unauthorized
            } else {
                DeviceStatus::Unknown
            };
            Some(RawDevice { serial, state })
        })
        .collect()
}
```

### Mock for tests

```rust
use mockall::mock;

mock! {
    pub AdbClient {}
    #[async_trait]
    impl AdbClient for AdbClient {
        async fn list_devices(&self) -> Result<Vec<RawDevice>>;
        async fn shell(&self, serial: &str, cmd: &str) -> Result<String>;
        async fn push(&self, serial: &str, local: &Path, remote: &str) -> Result<()>;
    }
}

#[tokio::test]
async fn test_fleet_manager_detects_new_device() {
    let mut mock_adb = MockAdbClient::new();
    mock_adb.expect_list_devices()
        .returning(|| Ok(vec![RawDevice {
            serial: "emulator-5554".into(),
            state: DeviceStatus::Online,
        }]));

    let manager = FleetManager::new(Arc::new(mock_adb));
    manager.poll().await.unwrap();

    assert_eq!(manager.devices().len(), 1);
}
```

## Common ADB commands used in this project

```bash
# List devices
adb devices -l

# Get device properties
adb -s <serial> shell getprop ro.product.model
adb -s <serial> shell getprop ro.build.version.release
adb -s <serial> shell getprop ro.product.cpu.abi   # check architecture (arm64-v8a required)

# Check if Termux is installed
adb -s <serial> shell pm list packages com.termux

# Install Termux APK (if sideloading)
adb -s <serial> install ./termux.apk

# Push a file
adb -s <serial> push ./script.sh /sdcard/script.sh

# Run a shell command
adb -s <serial> shell sh /sdcard/script.sh

# Forward port (phone port → localhost port)
adb -s <serial> forward tcp:18789 tcp:18789

# Tail logs
adb -s <serial> logcat -s OpenClaw

# Switch to WiFi ADB (for cluster mode, after initial USB setup)
adb -s <serial> tcpip 5555
adb connect <phone-ip>:5555

# Get phone IP address
adb -s <serial> shell ip route | awk '{print $9}'

# Battery and thermal info
adb -s <serial> shell cat /sys/class/power_supply/battery/capacity
adb -s <serial> shell cat /sys/class/power_supply/battery/status
adb -s <serial> shell dumpsys battery

# Screen management
adb -s <serial> shell settings put system screen_off_timeout 1000  # screen off after 1s
adb -s <serial> shell input keyevent 26                            # toggle screen on/off
```

## Error types

```rust
#[derive(thiserror::Error, Debug)]
pub enum AdbError {
    #[error("ADB binary not found. Please install Android Platform Tools.")]
    NotFound,
    #[error("Device {serial} not found or offline")]
    DeviceOffline { serial: String },
    #[error("Device {serial} is unauthorized — accept the USB debugging prompt on the phone")]
    Unauthorized { serial: String },
    #[error("Device {serial} has unsupported architecture: {arch} (arm64-v8a required)")]
    UnsupportedArch { serial: String, arch: String },
    #[error("ADB command failed: {0}")]
    CommandFailed(String),
    #[error("ADB command timed out after {timeout_secs}s")]
    Timeout { timeout_secs: u64 },
    #[error("Failed to parse ADB output: {0}")]
    ParseError(String),
}
```
