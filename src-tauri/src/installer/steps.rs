/// Installation state machine and step execution.

use std::sync::Arc;

use serde::Serialize;

use crate::adb::AdbClient;
use super::error::InstallerError;

/// Individual step in the installation pipeline.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
pub enum InstallStep {
    /// Verify ADB connection works.
    CheckAdb,
    /// Check device compatibility (arch, Android version, free space).
    CheckCompatibility,
    /// Check if Termux is already installed.
    CheckTermux,
    /// Download Termux APK if needed.
    DownloadTermux,
    /// Install Termux via `adb install`.
    InstallTermux,
    /// Set up proot-distro inside Termux.
    SetupProot,
    /// Install Node.js inside proot.
    InstallNode,
    /// Install OpenClaw agent.
    InstallOpenClaw,
    /// Run onboarding (API key setup).
    RunOnboarding,
    /// Installation complete.
    Done,
}

impl InstallStep {
    /// Return all steps in order.
    pub fn all() -> &'static [InstallStep] {
        &[
            Self::CheckAdb,
            Self::CheckCompatibility,
            Self::CheckTermux,
            Self::DownloadTermux,
            Self::InstallTermux,
            Self::SetupProot,
            Self::InstallNode,
            Self::InstallOpenClaw,
            Self::RunOnboarding,
            Self::Done,
        ]
    }

    /// Human-readable label for this step.
    pub fn label(&self) -> &'static str {
        match self {
            Self::CheckAdb => "Checking ADB connection",
            Self::CheckCompatibility => "Checking device compatibility",
            Self::CheckTermux => "Checking for existing Termux",
            Self::DownloadTermux => "Downloading Termux",
            Self::InstallTermux => "Installing Termux",
            Self::SetupProot => "Setting up proot-distro",
            Self::InstallNode => "Installing Node.js",
            Self::InstallOpenClaw => "Installing OpenClaw",
            Self::RunOnboarding => "Running onboarding",
            Self::Done => "Done",
        }
    }

    /// Get the next step in sequence, or None if this is Done.
    pub fn next(&self) -> Option<InstallStep> {
        let all = Self::all();
        let pos = all.iter().position(|s| s == self)?;
        all.get(pos + 1).copied()
    }

    /// Numeric index (0-based) for progress calculation.
    pub fn index(&self) -> usize {
        let all = Self::all();
        all.iter().position(|s| s == self).unwrap_or(0)
    }

    /// Total number of steps (including Done).
    pub fn total() -> usize {
        Self::all().len()
    }
}

/// Progress snapshot sent to the frontend via Tauri events.
#[derive(Debug, Clone, Serialize)]
pub struct InstallProgress {
    /// Device serial being installed.
    pub serial: String,
    /// Current step.
    pub step: InstallStep,
    /// Step label.
    pub label: String,
    /// Progress percentage (0-100).
    pub percent: u8,
    /// Log output from the current step.
    pub log: String,
    /// Whether installation has completed.
    pub done: bool,
    /// Error message if the step failed.
    pub error: Option<String>,
}

impl InstallProgress {
    /// Create a progress event for the current step.
    fn for_step(serial: &str, step: InstallStep, log: &str) -> Self {
        let total = InstallStep::total() - 1; // exclude Done from denominator
        let percent = if step == InstallStep::Done {
            100
        } else {
            ((step.index() as f64 / total as f64) * 100.0) as u8
        };
        Self {
            serial: serial.to_string(),
            step,
            label: step.label().to_string(),
            percent,
            log: log.to_string(),
            done: step == InstallStep::Done,
            error: None,
        }
    }

    /// Create an error progress event.
    fn error(serial: &str, step: InstallStep, err: &str) -> Self {
        let mut p = Self::for_step(serial, step, "");
        p.error = Some(err.to_string());
        p
    }
}

/// Drives the installation flow for a single device.
pub struct Installer {
    /// ADB client for device communication.
    adb: Arc<dyn AdbClient>,
    /// Device serial.
    serial: String,
    /// Current step.
    current_step: InstallStep,
    /// API key for onboarding (set by user before RunOnboarding).
    api_key: Option<String>,
    /// Whether Termux was already installed (skip download/install).
    termux_present: bool,
    /// Collected log output.
    log_buffer: Vec<String>,
}

impl Installer {
    /// Create a new installer for a device.
    pub fn new(adb: Arc<dyn AdbClient>, serial: String) -> Self {
        Self {
            adb,
            serial,
            current_step: InstallStep::CheckAdb,
            api_key: None,
            termux_present: false,
            log_buffer: Vec::new(),
        }
    }

    /// Set the API key for onboarding.
    pub fn set_api_key(&mut self, key: String) {
        self.api_key = Some(key);
    }

    /// Get the current step.
    pub fn current_step(&self) -> InstallStep {
        self.current_step
    }

    /// Get current progress snapshot.
    pub fn progress(&self) -> InstallProgress {
        InstallProgress::for_step(
            &self.serial,
            self.current_step,
            &self.log_buffer.join("\n"),
        )
    }

    /// Run the next step. Returns the progress after execution.
    pub async fn run_step(&mut self) -> Result<InstallProgress, InstallerError> {
        let step = self.current_step;
        let result = match step {
            InstallStep::CheckAdb => self.step_check_adb().await,
            InstallStep::CheckCompatibility => self.step_check_compatibility().await,
            InstallStep::CheckTermux => self.step_check_termux().await,
            InstallStep::DownloadTermux => self.step_download_termux().await,
            InstallStep::InstallTermux => self.step_install_termux().await,
            InstallStep::SetupProot => self.step_setup_proot().await,
            InstallStep::InstallNode => self.step_install_node().await,
            InstallStep::InstallOpenClaw => self.step_install_openclaw().await,
            InstallStep::RunOnboarding => self.step_run_onboarding().await,
            InstallStep::Done => return Ok(self.progress()),
        };

        match result {
            Ok(log) => {
                self.log_buffer.push(format!("[{}] {}", step.label(), log));
                // Advance to next step
                if let Some(next) = step.next() {
                    // Skip DownloadTermux and InstallTermux if Termux is already present
                    if self.termux_present
                        && (next == InstallStep::DownloadTermux
                            || next == InstallStep::InstallTermux)
                    {
                        self.current_step = InstallStep::SetupProot;
                        self.log_buffer.push(
                            "[Skipped] Termux already installed, skipping download/install"
                                .to_string(),
                        );
                    } else {
                        self.current_step = next;
                    }
                }
                Ok(self.progress())
            }
            Err(e) => {
                let progress = InstallProgress::error(&self.serial, step, &e.to_string());
                Err(e)
            }
        }
    }

    /// Run all remaining steps until Done or error.
    pub async fn run_all(&mut self) -> Result<InstallProgress, InstallerError> {
        while self.current_step != InstallStep::Done {
            self.run_step().await?;
        }
        Ok(self.progress())
    }

    /// Resume from a specific step (for recovery).
    pub fn resume_from(&mut self, step: InstallStep) {
        self.current_step = step;
    }

    // -- Individual step implementations --

    /// Verify ADB connection to the device.
    async fn step_check_adb(&self) -> Result<String, InstallerError> {
        let devices = self.adb.list_devices().await?;
        let found = devices.iter().any(|d| {
            d.serial == self.serial && d.status == crate::adb::DeviceStatus::Online
        });
        if !found {
            return Err(InstallerError::DeviceNotReady {
                serial: self.serial.clone(),
            });
        }
        Ok("Device connected and ADB ready".to_string())
    }

    /// Check device compatibility (architecture, Android version).
    async fn step_check_compatibility(&self) -> Result<String, InstallerError> {
        let arch = self
            .adb
            .shell(&self.serial, "getprop ro.product.cpu.abi")
            .await?;
        if !arch.contains("arm64") {
            return Err(InstallerError::UnsupportedArch { arch });
        }

        let version_str = self
            .adb
            .shell(&self.serial, "getprop ro.build.version.sdk")
            .await?;
        let sdk: u32 = version_str.trim().parse().unwrap_or(0);
        // Android 7.0 = API level 24
        if sdk < 24 {
            return Err(InstallerError::UnsupportedAndroid {
                version: version_str,
            });
        }

        Ok(format!("Compatible: arch={}, API level={}", arch, sdk))
    }

    /// Check if Termux is already installed.
    async fn step_check_termux(&mut self) -> Result<String, InstallerError> {
        let output = self
            .adb
            .shell(&self.serial, "pm list packages com.termux")
            .await?;
        if output.contains("com.termux") {
            self.termux_present = true;
            Ok("Termux is already installed".to_string())
        } else {
            self.termux_present = false;
            Ok("Termux not found, will install".to_string())
        }
    }

    /// Download Termux APK (placeholder — will download from GitHub).
    async fn step_download_termux(&self) -> Result<String, InstallerError> {
        // TODO: Actually download from GitHub releases
        // For now, assume the APK is bundled or already available
        Ok("Termux APK ready".to_string())
    }

    /// Install Termux via `adb install`.
    async fn step_install_termux(&self) -> Result<String, InstallerError> {
        // TODO: adb install with actual APK path
        let output = self
            .adb
            .shell(&self.serial, "pm list packages com.termux")
            .await?;
        if output.contains("com.termux") {
            Ok("Termux installed successfully".to_string())
        } else {
            Err(InstallerError::StepFailed {
                step: "InstallTermux".to_string(),
                reason: "Termux package not found after install".to_string(),
            })
        }
    }

    /// Set up proot-distro inside Termux.
    async fn step_setup_proot(&self) -> Result<String, InstallerError> {
        // Run setup commands inside Termux via adb shell
        let output = self
            .adb
            .shell(
                &self.serial,
                "run-as com.termux files/usr/bin/bash -c 'pkg install proot-distro -y 2>&1'",
            )
            .await?;
        Ok(format!("proot-distro setup: {}", output))
    }

    /// Install Node.js inside proot.
    async fn step_install_node(&self) -> Result<String, InstallerError> {
        let output = self
            .adb
            .shell(
                &self.serial,
                "run-as com.termux files/usr/bin/bash -c 'proot-distro login debian -- bash -c \"apt-get update && apt-get install -y nodejs npm 2>&1\"'",
            )
            .await?;
        Ok(format!("Node.js setup: {}", output))
    }

    /// Install OpenClaw agent.
    async fn step_install_openclaw(&self) -> Result<String, InstallerError> {
        let output = self
            .adb
            .shell(
                &self.serial,
                "run-as com.termux files/usr/bin/bash -c 'proot-distro login debian -- bash -c \"npm install -g openclaw 2>&1\"'",
            )
            .await?;
        Ok(format!("OpenClaw install: {}", output))
    }

    /// Run onboarding with API key.
    async fn step_run_onboarding(&self) -> Result<String, InstallerError> {
        let api_key = self.api_key.as_deref().unwrap_or("");
        if api_key.is_empty() {
            return Err(InstallerError::StepFailed {
                step: "RunOnboarding".to_string(),
                reason: "API key not provided".to_string(),
            });
        }

        let cmd = format!(
            "run-as com.termux files/usr/bin/bash -c 'OPENCLAW_API_KEY={} proot-distro login debian -- bash -c \"openclaw onboard --non-interactive 2>&1\"'",
            api_key
        );
        let output = self.adb.shell(&self.serial, &cmd).await?;
        Ok(format!("Onboarding: {}", output))
    }
}
