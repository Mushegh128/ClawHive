/// ADB-specific error types.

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

    #[error("I/O error: {0}")]
    Io(#[from] std::io::Error),
}
