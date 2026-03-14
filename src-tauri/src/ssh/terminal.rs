/// Interactive SSH terminal session for Pro mode.
///
/// Manages a PTY channel on the remote device, with bidirectional streaming
/// between the frontend (xterm.js) and the remote shell.

use std::collections::HashMap;
use std::sync::Arc;

use russh::keys::PrivateKeyWithHashAlg;
use russh::*;
use tauri::{AppHandle, Emitter};
use tokio::sync::{mpsc, Mutex};
use uuid::Uuid;

use crate::ssh::client::ClientHandler;
use crate::ssh::error::SshError;
use crate::ssh::keys::parse_private_key;

/// A running interactive terminal session.
pub struct TerminalSession {
    /// Unique session ID.
    pub id: String,
    /// Device serial this session belongs to.
    pub serial: String,
    /// Sender for writing data to the PTY.
    input_tx: mpsc::Sender<TerminalInput>,
    /// Handle to the background reader task.
    _task: tokio::task::JoinHandle<()>,
}

/// Messages sent to the terminal background task.
enum TerminalInput {
    /// Raw bytes to write to the PTY.
    Data(Vec<u8>),
    /// Resize the PTY window (cols, rows).
    Resize(u32, u32),
}

impl TerminalSession {
    /// Open a new interactive terminal on the remote device.
    pub async fn open(
        host: &str,
        port: u16,
        username: &str,
        private_key_openssh: &str,
        serial: String,
        app: AppHandle,
    ) -> Result<Self, SshError> {
        let session_id = Uuid::new_v4().to_string();

        // Connect
        let keypair = parse_private_key(private_key_openssh)?;
        let config = Arc::new(client::Config {
            inactivity_timeout: Some(std::time::Duration::from_secs(120)),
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

        // Open a PTY channel
        let mut channel = handle.channel_open_session().await.map_err(|e| {
            SshError::ChannelError(format!("Failed to open session channel: {}", e))
        })?;

        // Request a pseudo-terminal
        channel
            .request_pty(true, "xterm-256color", 80, 24, 0, 0, &[])
            .await
            .map_err(|e| SshError::ChannelError(format!("Failed to request PTY: {}", e)))?;

        // Request a shell
        channel
            .request_shell(true)
            .await
            .map_err(|e| SshError::ChannelError(format!("Failed to request shell: {}", e)))?;

        // Create input channel
        let (input_tx, mut input_rx) = mpsc::channel::<TerminalInput>(256);

        // Spawn background task for bidirectional streaming
        let event_name = format!("ssh-output-{}", session_id);
        let task = tokio::spawn(async move {
            loop {
                tokio::select! {
                    // Read from the SSH channel → emit to frontend
                    msg = channel.wait() => {
                        match msg {
                            Some(ChannelMsg::Data { data }) => {
                                let bytes = data.to_vec();
                                let _ = app.emit(&event_name, bytes);
                            }
                            Some(ChannelMsg::ExtendedData { data, ext: _ }) => {
                                let bytes = data.to_vec();
                                let _ = app.emit(&event_name, bytes);
                            }
                            Some(ChannelMsg::Eof) | None => {
                                // Channel closed
                                let _ = app.emit(&event_name, Vec::<u8>::new());
                                break;
                            }
                            _ => {}
                        }
                    }
                    // Read from input_rx → write to SSH channel
                    input = input_rx.recv() => {
                        match input {
                            Some(TerminalInput::Data(data)) => {
                                if channel.data(&data[..]).await.is_err() {
                                    break;
                                }
                            }
                            Some(TerminalInput::Resize(cols, rows)) => {
                                let _ = channel.window_change(cols, rows, 0, 0).await;
                            }
                            None => break, // Input channel closed
                        }
                    }
                }
            }
        });

        Ok(Self {
            id: session_id,
            serial,
            input_tx,
            _task: task,
        })
    }

    /// Write data to the terminal (from user keystrokes).
    pub async fn write(&self, data: Vec<u8>) -> Result<(), SshError> {
        self.input_tx
            .send(TerminalInput::Data(data))
            .await
            .map_err(|_| SshError::SessionDropped("Terminal input channel closed".into()))
    }

    /// Resize the terminal.
    pub async fn resize(&self, cols: u32, rows: u32) -> Result<(), SshError> {
        self.input_tx
            .send(TerminalInput::Resize(cols, rows))
            .await
            .map_err(|_| SshError::SessionDropped("Terminal input channel closed".into()))
    }
}

/// Manages all active terminal sessions.
pub struct TerminalManager {
    sessions: Mutex<HashMap<String, TerminalSession>>,
}

impl TerminalManager {
    /// Create a new empty terminal manager.
    pub fn new() -> Self {
        Self {
            sessions: Mutex::new(HashMap::new()),
        }
    }

    /// Add a session to the manager.
    pub async fn add(&self, session: TerminalSession) {
        let mut sessions = self.sessions.lock().await;
        sessions.insert(session.id.clone(), session);
    }

    /// Write data to a terminal session.
    pub async fn write(&self, session_id: &str, data: Vec<u8>) -> Result<(), SshError> {
        let sessions = self.sessions.lock().await;
        let session = sessions
            .get(session_id)
            .ok_or_else(|| SshError::SessionDropped(format!("No session: {}", session_id)))?;
        session.write(data).await
    }

    /// Resize a terminal session.
    pub async fn resize(&self, session_id: &str, cols: u32, rows: u32) -> Result<(), SshError> {
        let sessions = self.sessions.lock().await;
        let session = sessions
            .get(session_id)
            .ok_or_else(|| SshError::SessionDropped(format!("No session: {}", session_id)))?;
        session.resize(cols, rows).await
    }

    /// Close and remove a terminal session.
    pub async fn close(&self, session_id: &str) {
        self.sessions.lock().await.remove(session_id);
        // TerminalSession::drop will abort the background task
    }

    /// Get the number of active sessions.
    pub async fn session_count(&self) -> usize {
        self.sessions.lock().await.len()
    }
}
