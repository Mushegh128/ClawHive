/// Device state management.
///
/// This module manages the fleet of connected devices,
/// tracking their state and driving state transitions.

pub mod config;
mod device;
mod manager;

pub use device::{ConnectionMethod, Device, DeviceState};
pub use manager::FleetManager;

#[cfg(test)]
mod tests;
