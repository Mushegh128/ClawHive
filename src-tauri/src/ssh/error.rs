/// SSH error types for the SSH module.

use thiserror::Error;

/// Errors that can occur during SSH operations.
#[derive(Error, Debug)]
pub enum SshError {
    /// Failed to connect to the SSH server.
    #[error("SSH connection failed to {host}:{port}: {reason}")]
    ConnectionFailed {
        host: String,
        port: u16,
        reason: String,
    },

    /// Connection timed out.
    #[error("SSH connection to {host}:{port} timed out after {timeout_secs}s")]
    Timeout {
        host: String,
        port: u16,
        timeout_secs: u64,
    },

    /// Authentication failed (wrong key, rejected, etc.).
    #[error("SSH authentication failed: {reason}")]
    AuthFailed { reason: String },

    /// A command executed over SSH returned a non-zero exit code.
    #[error("SSH command failed (exit {code}): {stderr}")]
    CommandFailed {
        cmd: String,
        code: i32,
        stderr: String,
    },

    /// The SSH session was dropped unexpectedly.
    #[error("SSH session dropped: {0}")]
    SessionDropped(String),

    /// SSH key generation or loading error.
    #[error("SSH key error: {0}")]
    KeyError(String),

    /// SSH channel error (open, read, write).
    #[error("SSH channel error: {0}")]
    ChannelError(String),

    /// Device not found in the fleet.
    #[error("Device not found: {serial}")]
    DeviceNotFound { serial: String },
}
