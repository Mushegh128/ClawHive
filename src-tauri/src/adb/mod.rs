/// ADB detection and command execution.
///
/// This module handles communication with Android devices via ADB,
/// including device detection, shell commands, and file transfers.

mod client;
mod error;
pub mod network;
mod types;

pub use client::RealAdbClient;
pub use error::AdbError;
pub use types::{AdbClient, DeviceStatus, RawDevice};

#[cfg(test)]
mod tests;
