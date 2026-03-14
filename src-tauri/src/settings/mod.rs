/// Application settings — theme, update channel, first-launch flag.
///
/// Stored as a JSON file in the Tauri app data directory.

mod store;
#[cfg(test)]
mod tests;

pub use store::{load_settings, save_settings, AppSettings, Theme, UpdateChannel};
