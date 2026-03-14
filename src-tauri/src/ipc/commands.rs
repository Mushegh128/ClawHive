/// Returns a greeting — placeholder command for smoke testing.
#[tauri::command]
pub fn greet(name: &str) -> String {
    format!("Hello, {}! ClawHive is running.", name)
}
