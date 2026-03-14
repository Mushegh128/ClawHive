/// Installer-specific error types.

#[derive(thiserror::Error, Debug)]
pub enum InstallerError {
    #[error("ADB error: {0}")]
    Adb(#[from] crate::adb::AdbError),

    #[error("Step '{step}' failed: {reason}")]
    StepFailed { step: String, reason: String },

    #[error("Step '{step}' timed out after {timeout_secs}s")]
    StepTimeout { step: String, timeout_secs: u64 },

    #[error("Device {serial} is not in AdbEnabled state")]
    DeviceNotReady { serial: String },

    #[error("Unsupported architecture: {arch} (arm64-v8a required)")]
    UnsupportedArch { arch: String },

    #[error("Android version {version} is too old (minimum 7.0 required)")]
    UnsupportedAndroid { version: String },

    #[error("Installation was cancelled")]
    Cancelled,
}
