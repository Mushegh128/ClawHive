/// Real ADB client that spawns the `adb` binary.

use std::path::{Path, PathBuf};
use std::process::Command;

use async_trait::async_trait;

use super::error::AdbError;
use super::types::{parse_adb_devices, AdbClient, RawDevice};

/// ADB client implementation that calls the real `adb` binary.
pub struct RealAdbClient {
    /// Path to the `adb` executable.
    adb_path: PathBuf,
}

impl RealAdbClient {
    /// Create a new client. Attempts to find `adb` in PATH if no explicit path given.
    pub fn new(adb_path: Option<PathBuf>) -> Result<Self, AdbError> {
        let path = match adb_path {
            Some(p) => p,
            None => Self::find_adb()?,
        };
        Ok(Self { adb_path: path })
    }

    /// Locate the `adb` binary in PATH.
    fn find_adb() -> Result<PathBuf, AdbError> {
        let output = Command::new("where")
            .arg("adb")
            .output()
            .map_err(|_| AdbError::NotFound)?;

        if !output.status.success() {
            // Fallback: try `which` (for MSYS/Git Bash)
            let output2 = Command::new("which")
                .arg("adb")
                .output()
                .map_err(|_| AdbError::NotFound)?;
            if !output2.status.success() {
                return Err(AdbError::NotFound);
            }
            let path_str = String::from_utf8_lossy(&output2.stdout)
                .lines()
                .next()
                .unwrap_or("")
                .trim()
                .to_string();
            return Ok(PathBuf::from(path_str));
        }

        let path_str = String::from_utf8_lossy(&output.stdout)
            .lines()
            .next()
            .unwrap_or("")
            .trim()
            .to_string();
        Ok(PathBuf::from(path_str))
    }

    /// Run an adb command and return (stdout, stderr).
    fn run_adb(&self, args: &[&str]) -> Result<String, AdbError> {
        let output = Command::new(&self.adb_path)
            .args(args)
            .output()
            .map_err(AdbError::Io)?;

        let stdout = String::from_utf8_lossy(&output.stdout).to_string();
        let stderr = String::from_utf8_lossy(&output.stderr).to_string();

        if !output.status.success() {
            return Err(AdbError::CommandFailed(format!(
                "adb {} failed: {}",
                args.join(" "),
                stderr.trim()
            )));
        }

        Ok(stdout)
    }
}

#[async_trait]
impl AdbClient for RealAdbClient {
    /// List all connected devices by running `adb devices -l`.
    async fn list_devices(&self) -> Result<Vec<RawDevice>, AdbError> {
        let output = self.run_adb(&["devices", "-l"])?;
        Ok(parse_adb_devices(&output))
    }

    /// Run a shell command on a specific device.
    async fn shell(&self, serial: &str, cmd: &str) -> Result<String, AdbError> {
        let output = self.run_adb(&["-s", serial, "shell", cmd])?;
        Ok(output.trim().to_string())
    }

    /// Push a local file to the device.
    async fn push(&self, serial: &str, local: &Path, remote: &str) -> Result<(), AdbError> {
        let local_str = local.to_string_lossy();
        self.run_adb(&["-s", serial, "push", &local_str, remote])?;
        Ok(())
    }

    /// Switch a device to TCP/IP mode on the given port.
    async fn tcpip(&self, serial: &str, port: u16) -> Result<String, AdbError> {
        let output = self.run_adb(&["-s", serial, "tcpip", &port.to_string()])?;
        Ok(output.trim().to_string())
    }

    /// Connect to a device over TCP/IP.
    async fn connect_ip(&self, host: &str, port: u16) -> Result<String, AdbError> {
        let output = self.run_adb(&["connect", &format!("{}:{}", host, port)])?;
        Ok(output.trim().to_string())
    }

    /// Forward a local TCP port to a remote port on the device.
    async fn forward(
        &self,
        serial: &str,
        local_port: u16,
        remote_port: u16,
    ) -> Result<(), AdbError> {
        self.run_adb(&[
            "-s",
            serial,
            "forward",
            &format!("tcp:{}", local_port),
            &format!("tcp:{}", remote_port),
        ])?;
        Ok(())
    }
}
