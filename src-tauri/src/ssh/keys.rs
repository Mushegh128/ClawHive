/// SSH key generation and management.

use rand_core::OsRng;
use russh::keys::{Algorithm, PrivateKey};
use ssh_key::LineEnding;

use crate::ssh::error::SshError;

/// Trait for storing and retrieving SSH private keys. Mockable for testing.
pub trait KeyStore: Send + Sync {
    /// Store the private key in OpenSSH format.
    fn store_private_key(&self, openssh_key: &str) -> Result<(), SshError>;
    /// Load the private key in OpenSSH format. Returns None if not stored.
    fn load_private_key(&self) -> Result<Option<String>, SshError>;
}

/// In-memory key store for testing.
pub struct MemoryKeyStore {
    key: std::sync::Mutex<Option<String>>,
}

impl MemoryKeyStore {
    /// Create a new empty in-memory key store.
    pub fn new() -> Self {
        Self {
            key: std::sync::Mutex::new(None),
        }
    }
}

impl KeyStore for MemoryKeyStore {
    fn store_private_key(&self, openssh_key: &str) -> Result<(), SshError> {
        *self.key.lock().unwrap() = Some(openssh_key.to_string());
        Ok(())
    }

    fn load_private_key(&self) -> Result<Option<String>, SshError> {
        Ok(self.key.lock().unwrap().clone())
    }
}

/// Generate an Ed25519 SSH keypair.
///
/// Returns (private_key_openssh, public_key_openssh).
pub fn generate_keypair() -> Result<(String, String), SshError> {
    let private_key = PrivateKey::random(&mut OsRng, Algorithm::Ed25519)
        .map_err(|e| SshError::KeyError(format!("Failed to generate Ed25519 keypair: {}", e)))?;

    let private_openssh = private_key
        .to_openssh(LineEnding::LF)
        .map_err(|e| SshError::KeyError(format!("Failed to encode private key: {}", e)))?
        .to_string();

    let public_openssh = format!(
        "{} clawhive@localhost",
        private_key.public_key().to_openssh()
            .map_err(|e| SshError::KeyError(format!("Failed to encode public key: {}", e)))?
    );

    Ok((private_openssh, public_openssh))
}

/// Parse an OpenSSH-format private key string back into a PrivateKey.
pub fn parse_private_key(openssh_key: &str) -> Result<PrivateKey, SshError> {
    russh::keys::load_secret_key(openssh_key, None)
        .map_err(|e| SshError::KeyError(format!("Failed to decode private key: {}", e)))
}
