/// SSH traits and data types.

use async_trait::async_trait;

use crate::ssh::error::SshError;

/// Output from an SSH command execution.
#[derive(Debug, Clone)]
pub struct SshOutput {
    /// Standard output.
    pub stdout: String,
    /// Standard error.
    pub stderr: String,
    /// Exit code (0 = success).
    pub exit_code: i32,
}

impl SshOutput {
    /// Returns true if the command succeeded (exit code 0).
    pub fn success(&self) -> bool {
        self.exit_code == 0
    }
}

/// Trait for creating SSH connections. Mockable for testing.
#[cfg_attr(test, mockall::automock)]
#[async_trait]
pub trait SshExecutor: Send + Sync {
    /// Connect to a host and return a session.
    async fn connect(
        &self,
        host: &str,
        port: u16,
        username: &str,
        private_key_pem: &str,
    ) -> Result<Box<dyn SshSession>, SshError>;
}

/// Trait for an active SSH session. Mockable for testing.
#[cfg_attr(test, mockall::automock)]
#[async_trait]
pub trait SshSession: Send + Sync {
    /// Execute a command and return the full output.
    async fn exec(&self, command: &str) -> Result<SshOutput, SshError>;

    /// Check if the session is still alive.
    async fn is_alive(&self) -> bool;
}
