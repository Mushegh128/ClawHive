/// ADB network utility functions — IP detection and subnet comparison.

/// Parse the output of `adb shell ip route` to extract the device's WiFi IP.
///
/// Looks for a line like: `192.168.1.0/24 dev wlan0 ... src 192.168.1.105`
/// Returns the IP after "src".
pub fn parse_device_ip(ip_route_output: &str) -> Option<String> {
    for line in ip_route_output.lines() {
        if line.contains("wlan") {
            if let Some(src_idx) = line.find("src ") {
                let after_src = &line[src_idx + 4..];
                let ip = after_src.split_whitespace().next()?;
                if is_valid_ipv4(ip) {
                    return Some(ip.to_string());
                }
            }
        }
    }
    None
}

/// Check if two IPv4 addresses are on the same /24 subnet.
pub fn are_same_subnet(ip1: &str, ip2: &str) -> bool {
    let parts1: Vec<&str> = ip1.split('.').collect();
    let parts2: Vec<&str> = ip2.split('.').collect();
    if parts1.len() != 4 || parts2.len() != 4 {
        return false;
    }
    parts1[0] == parts2[0] && parts1[1] == parts2[1] && parts1[2] == parts2[2]
}

/// Basic IPv4 validation.
fn is_valid_ipv4(s: &str) -> bool {
    let parts: Vec<&str> = s.split('.').collect();
    if parts.len() != 4 {
        return false;
    }
    parts.iter().all(|p| p.parse::<u8>().is_ok())
}
