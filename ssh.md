# ClawHive — SSH module

## What this skill covers

Connecting to phones over SSH after OpenClaw is installed, running commands, streaming output to frontend.

## Setup

```toml
# Cargo.toml
[dependencies]
russh = "0.44"
russh-keys = "0.44"
tokio = { version = "1", features = ["full"] }
```

## Key patterns

### SshExecutor trait (always mock this in tests)

```rust
#[async_trait]
pub trait SshExecutor: Send + Sync {
    async fn connect(&self, host: &str, port: u16, user: &str) -> Result<Box<dyn SshSession>>;
}

#[async_trait]
pub trait SshSession: Send + Sync {
    async fn exec(&self, command: &str) -> Result<SshOutput>;
    async fn exec_stream(&self, command: &str, tx: mpsc::Sender<String>) -> Result<()>;
}

pub struct SshOutput {
    pub stdout: String,
    pub stderr: String,
    pub exit_code: i32,
}
```

### Connect using SSH key (not password)

```rust
// Key management:
// 1. On first app run: generate Ed25519 keypair
// 2. Store private key in OS keychain (keyring crate)
// 3. During phone install: push public key via ADB
//    adb shell "mkdir -p ~/.ssh && echo '<pubkey>' >> ~/.ssh/authorized_keys"
// 4. Never store private key on disk or in SQLite

pub async fn connect_with_key(
    host: &str,
    port: u16,
    private_key: &str,
) -> Result<SshConnection> {
    let key = russh_keys::decode_secret_key(private_key, None)?;
    let mut config = russh::client::Config::default();
    config.connection_timeout = Some(Duration::from_secs(10));
    config.keepalive_interval = Some(Duration::from_secs(15));
    let config = Arc::new(config);
    let sh = Handler {};
    let mut session = russh::client::connect(config, (host, port), sh).await?;
    session.authenticate_publickey("root", Arc::new(key)).await?;
    Ok(SshConnection { session })
}
```

### Stream command output to frontend

```rust
// Use Tauri events to push log lines in real time
pub async fn exec_streaming(
    &self,
    command: &str,
    app_handle: &AppHandle,
    device_serial: &str,
) -> Result<i32> {
    let (tx, mut rx) = mpsc::channel::<String>(100);

    let cmd = command.to_string();
    let session = self.session.clone();
    tokio::spawn(async move {
        session.exec_stream(&cmd, tx).await
    });

    while let Some(line) = rx.recv().await {
        app_handle.emit("device-log", LogEvent {
            serial: device_serial.to_string(),
            line,
        })?;
    }

    Ok(0)
}
```

### Common commands run over SSH

Note: Termux/proot environments do not have systemd. Always use the `pgrep` fallback.

```bash
# Check OpenClaw gateway status (Termux — no systemd)
pgrep -f "openclaw gateway" && echo "running" || echo "stopped"

# Start gateway
openclaw gateway start

# Stop gateway
openclaw gateway stop

# Get memory usage
free -m | awk '/Mem:/ {print $3"/"$2}'

# Get CPU usage (1-second sample)
top -bn1 | grep "Cpu(s)" | awk '{print $2}'

# Tail OpenClaw logs
tail -f ~/.openclaw/logs/gateway.log

# Check OpenClaw version
openclaw --version

# Update OpenClaw
npm update -g openclaw
```

### Connection pool for fleet monitoring

```rust
// When monitoring 10+ phones every 5s, creating a new SSH connection
// each time is expensive. Maintain a pool of persistent connections.

pub struct SshPool {
    connections: DashMap<String, Arc<SshConnection>>, // keyed by device serial
}

impl SshPool {
    /// Get or create a connection for a device.
    /// Reuses existing connection if still alive.
    pub async fn get(&self, serial: &str, host: &str, port: u16) -> Result<Arc<SshConnection>> {
        if let Some(conn) = self.connections.get(serial) {
            if conn.is_alive().await {
                return Ok(conn.clone());
            }
            // Connection dead — remove and reconnect
            self.connections.remove(serial);
        }
        let conn = Arc::new(connect_with_key(host, port, &self.get_private_key()?).await?);
        self.connections.insert(serial.to_string(), conn.clone());
        Ok(conn)
    }

    /// Drop connection for a device (e.g., on USB disconnect).
    pub fn remove(&self, serial: &str) {
        self.connections.remove(serial);
    }
}
```

## Error types

```rust
#[derive(thiserror::Error, Debug)]
pub enum SshError {
    #[error("Cannot connect to {host}:{port} — phone may be unreachable")]
    ConnectionFailed { host: String, port: u16 },
    #[error("Connection to {host}:{port} timed out after {timeout_secs}s")]
    Timeout { host: String, port: u16, timeout_secs: u64 },
    #[error("SSH authentication failed — key may not be installed on phone")]
    AuthFailed,
    #[error("Command '{cmd}' exited with code {code}: {stderr}")]
    CommandFailed { cmd: String, code: i32, stderr: String },
    #[error("SSH session dropped unexpectedly")]
    SessionDropped,
}
```

## Testing with mock SSH

```rust
mock! {
    pub SshExecutor {}
    #[async_trait]
    impl SshExecutor for SshExecutor {
        async fn connect(&self, host: &str, port: u16, user: &str) -> Result<Box<dyn SshSession>>;
    }
}

#[tokio::test]
async fn test_fleet_monitor_reads_cpu_usage() {
    let mut mock_session = MockSshSession::new();
    mock_session.expect_exec()
        .with(eq("top -bn1 | grep 'Cpu(s)'"))
        .returning(|_| Ok(SshOutput {
            stdout: "%Cpu(s): 12.5 us".into(),
            stderr: String::new(),
            exit_code: 0,
        }));

    let monitor = FleetMonitor::new(Box::new(mock_session));
    let stats = monitor.get_cpu("emulator-5554").await.unwrap();
    assert!((stats.usage - 12.5).abs() < 0.1);
}
```
