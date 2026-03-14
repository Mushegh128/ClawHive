#[cfg(test)]
mod tests {
    use std::sync::Arc;

    use async_trait::async_trait;

    use crate::ssh::error::SshError;
    use crate::ssh::keys::{generate_keypair, KeyStore, MemoryKeyStore};
    use crate::ssh::pool::SshPool;
    use crate::ssh::types::{SshExecutor, SshOutput, SshSession};

    // -- SshOutput tests --

    #[test]
    fn test_ssh_output_success_when_exit_zero() {
        let output = SshOutput {
            stdout: "hello".into(),
            stderr: String::new(),
            exit_code: 0,
        };
        assert!(output.success());
    }

    #[test]
    fn test_ssh_output_failure_when_exit_nonzero() {
        let output = SshOutput {
            stdout: String::new(),
            stderr: "error".into(),
            exit_code: 1,
        };
        assert!(!output.success());
    }

    // -- SshError display tests --

    #[test]
    fn test_ssh_error_connection_failed_display() {
        let err = SshError::ConnectionFailed {
            host: "192.168.1.10".into(),
            port: 8022,
            reason: "refused".into(),
        };
        let msg = err.to_string();
        assert!(msg.contains("192.168.1.10"));
        assert!(msg.contains("8022"));
        assert!(msg.contains("refused"));
    }

    #[test]
    fn test_ssh_error_auth_failed_display() {
        let err = SshError::AuthFailed {
            reason: "key rejected".into(),
        };
        assert!(err.to_string().contains("key rejected"));
    }

    #[test]
    fn test_ssh_error_command_failed_display() {
        let err = SshError::CommandFailed {
            cmd: "ls".into(),
            code: 2,
            stderr: "not found".into(),
        };
        let msg = err.to_string();
        assert!(msg.contains("exit 2"));
        assert!(msg.contains("not found"));
    }

    // -- Key generation tests --

    #[test]
    fn test_generate_keypair_produces_valid_keys() {
        let (private_key, public_key) = generate_keypair().unwrap();
        assert!(!private_key.is_empty());
        assert!(public_key.contains("ssh-ed25519"));
        assert!(public_key.contains("clawhive@localhost"));
    }

    #[test]
    fn test_generate_keypair_produces_unique_keys() {
        let (key1, _) = generate_keypair().unwrap();
        let (key2, _) = generate_keypair().unwrap();
        assert_ne!(key1, key2);
    }

    // -- MemoryKeyStore tests --

    #[test]
    fn test_memory_keystore_empty_initially() {
        let store = MemoryKeyStore::new();
        assert!(store.load_private_key().unwrap().is_none());
    }

    #[test]
    fn test_memory_keystore_store_and_load() {
        let store = MemoryKeyStore::new();
        store.store_private_key("test-key-data").unwrap();
        let loaded = store.load_private_key().unwrap();
        assert_eq!(loaded, Some("test-key-data".to_string()));
    }

    // -- SshPool tests with mock --

    /// Mock SSH session for pool tests.
    struct MockSession {
        alive: bool,
    }

    #[async_trait]
    impl SshSession for MockSession {
        async fn exec(&self, command: &str) -> Result<SshOutput, SshError> {
            Ok(SshOutput {
                stdout: format!("executed: {}", command),
                stderr: String::new(),
                exit_code: 0,
            })
        }

        async fn is_alive(&self) -> bool {
            self.alive
        }
    }

    /// Mock SSH executor for pool tests.
    struct MockExecutor;

    #[async_trait]
    impl SshExecutor for MockExecutor {
        async fn connect(
            &self,
            _host: &str,
            _port: u16,
            _username: &str,
            _private_key: &str,
        ) -> Result<Box<dyn SshSession>, SshError> {
            Ok(Box::new(MockSession { alive: true }))
        }
    }

    #[tokio::test]
    async fn test_pool_exec_on_creates_connection() {
        let pool = SshPool::new(Arc::new(MockExecutor), "fake-key".into());
        assert_eq!(pool.session_count().await, 0);

        let output = pool
            .exec_on("DEV001", "127.0.0.1", 8022, "root", "echo hi")
            .await
            .unwrap();

        assert!(output.stdout.contains("executed: echo hi"));
        assert_eq!(pool.session_count().await, 1);
    }

    #[tokio::test]
    async fn test_pool_exec_on_reuses_session() {
        let pool = SshPool::new(Arc::new(MockExecutor), "fake-key".into());

        pool.exec_on("DEV001", "127.0.0.1", 8022, "root", "cmd1")
            .await
            .unwrap();
        pool.exec_on("DEV001", "127.0.0.1", 8022, "root", "cmd2")
            .await
            .unwrap();

        // Still only one session
        assert_eq!(pool.session_count().await, 1);
    }

    #[tokio::test]
    async fn test_pool_remove_drops_session() {
        let pool = SshPool::new(Arc::new(MockExecutor), "fake-key".into());

        pool.exec_on("DEV001", "127.0.0.1", 8022, "root", "cmd")
            .await
            .unwrap();
        assert_eq!(pool.session_count().await, 1);

        pool.remove("DEV001").await;
        assert_eq!(pool.session_count().await, 0);
    }

    #[tokio::test]
    async fn test_pool_is_connected() {
        let pool = SshPool::new(Arc::new(MockExecutor), "fake-key".into());

        assert!(!pool.is_connected("DEV001").await);

        pool.exec_on("DEV001", "127.0.0.1", 8022, "root", "cmd")
            .await
            .unwrap();

        assert!(pool.is_connected("DEV001").await);
    }
}
