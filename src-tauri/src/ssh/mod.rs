/// SSH connection to phones.
///
/// This module handles SSH connections for running commands
/// on phones after OpenClaw is installed.

pub mod client;
pub mod error;
pub mod keys;
pub mod pool;
pub mod terminal;
pub mod types;

pub use client::RealSshExecutor;
pub use error::SshError;
pub use keys::{generate_keypair, parse_private_key, KeyStore, MemoryKeyStore};
pub use pool::SshPool;
pub use terminal::{TerminalManager, TerminalSession};
pub use types::{SshExecutor, SshOutput, SshSession};

#[cfg(test)]
mod tests;
