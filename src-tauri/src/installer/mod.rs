/// OpenClaw installation flow.
///
/// This module drives the multi-step installation of
/// openclaw-termux on Android devices.

mod error;
mod steps;

pub use error::InstallerError;
pub use steps::{InstallStep, Installer, InstallProgress};

#[cfg(test)]
mod tests;
