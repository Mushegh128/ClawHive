/// SSH connection pool — caches active sessions per device.

use std::collections::HashMap;
use std::sync::Arc;

use tokio::sync::Mutex;

use crate::ssh::error::SshError;
use crate::ssh::types::{SshExecutor, SshSession};

/// Connection info for a device.
struct PoolEntry {
    session: Box<dyn SshSession>,
    host: String,
    port: u16,
    username: String,
}

/// Pool of SSH sessions keyed by device serial.
pub struct SshPool {
    executor: Arc<dyn SshExecutor>,
    sessions: Mutex<HashMap<String, PoolEntry>>,
    /// Private key in OpenSSH format.
    private_key: String,
}

impl SshPool {
    /// Create a new SSH pool with the given executor and private key.
    pub fn new(executor: Arc<dyn SshExecutor>, private_key: String) -> Self {
        Self {
            executor,
            sessions: Mutex::new(HashMap::new()),
            private_key,
        }
    }

    /// Execute a command on a device, using a pooled connection.
    ///
    /// Creates a connection if one doesn't exist, or reconnects if the
    /// existing session is dead.
    pub async fn exec_on(
        &self,
        serial: &str,
        host: &str,
        port: u16,
        username: &str,
        command: &str,
    ) -> Result<crate::ssh::types::SshOutput, SshError> {
        let mut sessions = self.sessions.lock().await;

        // Check if we have a live session
        let need_reconnect = match sessions.get(serial) {
            Some(entry) => !entry.session.is_alive().await,
            None => true,
        };

        if need_reconnect {
            let session = self
                .executor
                .connect(host, port, username, &self.private_key)
                .await?;

            sessions.insert(
                serial.to_string(),
                PoolEntry {
                    session,
                    host: host.to_string(),
                    port,
                    username: username.to_string(),
                },
            );
        }

        let entry = sessions
            .get(serial)
            .ok_or_else(|| SshError::SessionDropped("Session disappeared after insert".into()))?;

        entry.session.exec(command).await
    }

    /// Remove a session from the pool (e.g. when a device goes offline).
    pub async fn remove(&self, serial: &str) {
        self.sessions.lock().await.remove(serial);
    }

    /// Check if a session exists and is alive for the given device serial.
    pub async fn is_connected(&self, serial: &str) -> bool {
        let sessions = self.sessions.lock().await;
        match sessions.get(serial) {
            Some(entry) => entry.session.is_alive().await,
            None => false,
        }
    }

    /// Return the number of active sessions.
    pub async fn session_count(&self) -> usize {
        self.sessions.lock().await.len()
    }
}
