/// Real SSH client implementation using russh.

use std::sync::Arc;

use async_trait::async_trait;
use russh::keys::PrivateKeyWithHashAlg;
use russh::*;

use crate::ssh::error::SshError;
use crate::ssh::keys::parse_private_key;
use crate::ssh::types::{SshExecutor, SshOutput, SshSession};

/// SSH client handler for russh — accepts all host keys (for now).
pub struct ClientHandler;

impl client::Handler for ClientHandler {
    type Error = russh::Error;

    fn check_server_key(
        &mut self,
        _server_public_key: &russh::keys::PublicKey,
    ) -> impl std::future::Future<Output = Result<bool, Self::Error>> + Send {
        // Accept all host keys for now.
        // TODO: Implement known-hosts checking in Phase 5.
        log::debug!("Accepting server host key (known-hosts not yet implemented)");
        async { Ok(true) }
    }
}

/// Real SSH executor that connects using russh.
pub struct RealSshExecutor;

impl RealSshExecutor {
    /// Create a new SSH executor.
    pub fn new() -> Self {
        Self
    }
}

#[async_trait]
impl SshExecutor for RealSshExecutor {
    async fn connect(
        &self,
        host: &str,
        port: u16,
        username: &str,
        private_key_openssh: &str,
    ) -> Result<Box<dyn SshSession>, SshError> {
        let keypair = parse_private_key(private_key_openssh)?;

        let config = Arc::new(client::Config {
            inactivity_timeout: Some(std::time::Duration::from_secs(30)),
            keepalive_interval: Some(std::time::Duration::from_secs(15)),
            ..Default::default()
        });

        let handler = ClientHandler;
        let mut handle = client::connect(config, (host, port), handler)
            .await
            .map_err(|e| SshError::ConnectionFailed {
                host: host.to_string(),
                port,
                reason: e.to_string(),
            })?;

        let key_with_alg = PrivateKeyWithHashAlg::new(Arc::new(keypair), None);
        let auth_result = handle
            .authenticate_publickey(username, key_with_alg)
            .await
            .map_err(|e| SshError::AuthFailed {
                reason: e.to_string(),
            })?;

        if !auth_result.success() {
            return Err(SshError::AuthFailed {
                reason: "Server rejected public key".into(),
            });
        }

        Ok(Box::new(RealSshSession {
            handle: Arc::new(tokio::sync::Mutex::new(handle)),
        }))
    }
}

/// A real SSH session backed by a russh handle.
pub struct RealSshSession {
    handle: Arc<tokio::sync::Mutex<client::Handle<ClientHandler>>>,
}

#[async_trait]
impl SshSession for RealSshSession {
    async fn exec(&self, command: &str) -> Result<SshOutput, SshError> {
        let handle = self.handle.lock().await;

        let mut channel = handle.channel_open_session().await.map_err(|e| {
            SshError::ChannelError(format!("Failed to open session channel: {}", e))
        })?;

        channel.exec(true, command).await.map_err(|e| {
            SshError::ChannelError(format!("Failed to execute command: {}", e))
        })?;

        let mut stdout = String::new();
        let mut stderr = String::new();
        let mut exit_code = 0i32;

        loop {
            match channel.wait().await {
                Some(ChannelMsg::Data { data }) => {
                    stdout.push_str(&String::from_utf8_lossy(&data));
                }
                Some(ChannelMsg::ExtendedData { data, ext }) => {
                    if ext == 1 {
                        stderr.push_str(&String::from_utf8_lossy(&data));
                    }
                }
                Some(ChannelMsg::ExitStatus { exit_status }) => {
                    exit_code = exit_status as i32;
                }
                Some(ChannelMsg::Eof) | None => break,
                _ => {}
            }
        }

        Ok(SshOutput {
            stdout,
            stderr,
            exit_code,
        })
    }

    async fn is_alive(&self) -> bool {
        // Try to open and immediately close a session channel as a health check.
        let handle = self.handle.lock().await;
        match handle.channel_open_session().await {
            Ok(channel) => {
                // Channel opened successfully — session is alive.
                drop(channel);
                true
            }
            Err(_) => false,
        }
    }
}
