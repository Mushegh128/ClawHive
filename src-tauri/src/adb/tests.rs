#[cfg(test)]
mod tests {
    use crate::adb::types::{parse_adb_devices, DeviceStatus};

    #[test]
    fn test_parse_adb_devices_returns_empty_for_no_devices() {
        let output = "List of devices attached\n\n";
        let devices = parse_adb_devices(output);
        assert!(devices.is_empty());
    }

    #[test]
    fn test_parse_adb_devices_parses_single_device() {
        let output = "List of devices attached\nemulator-5554\tdevice product:sdk model:sdk\n\n";
        let devices = parse_adb_devices(output);
        assert_eq!(devices.len(), 1);
        assert_eq!(devices[0].serial, "emulator-5554");
        assert_eq!(devices[0].status, DeviceStatus::Online);
    }

    #[test]
    fn test_parse_adb_devices_parses_multiple_devices() {
        let output = "\
List of devices attached
emulator-5554\tdevice product:sdk model:sdk
R3CN10ABCDE\tdevice usb:1-1 product:coral model:Pixel_4
ABC123\toffline

";
        let devices = parse_adb_devices(output);
        assert_eq!(devices.len(), 3);
        assert_eq!(devices[0].serial, "emulator-5554");
        assert_eq!(devices[0].status, DeviceStatus::Online);
        assert_eq!(devices[1].serial, "R3CN10ABCDE");
        assert_eq!(devices[1].status, DeviceStatus::Online);
        assert_eq!(devices[2].serial, "ABC123");
        assert_eq!(devices[2].status, DeviceStatus::Offline);
    }

    #[test]
    fn test_parse_adb_devices_handles_offline_device() {
        let output = "List of devices attached\nR3CN10ABCDE\toffline\n\n";
        let devices = parse_adb_devices(output);
        assert_eq!(devices.len(), 1);
        assert_eq!(devices[0].status, DeviceStatus::Offline);
    }

    #[test]
    fn test_parse_adb_devices_handles_unauthorized_device() {
        let output = "List of devices attached\nXYZA1234\tunauthorized\n\n";
        let devices = parse_adb_devices(output);
        assert_eq!(devices.len(), 1);
        assert_eq!(devices[0].serial, "XYZA1234");
        assert_eq!(devices[0].status, DeviceStatus::Unauthorized);
    }

    #[test]
    fn test_parse_adb_devices_handles_unknown_status() {
        let output = "List of devices attached\nABC\trecovery\n\n";
        let devices = parse_adb_devices(output);
        assert_eq!(devices.len(), 1);
        assert_eq!(devices[0].status, DeviceStatus::Unknown);
    }

    #[test]
    fn test_parse_adb_devices_handles_empty_output() {
        let output = "";
        let devices = parse_adb_devices(output);
        assert!(devices.is_empty());
    }

    #[test]
    fn test_parse_adb_devices_handles_header_only() {
        let output = "List of devices attached\n";
        let devices = parse_adb_devices(output);
        assert!(devices.is_empty());
    }

    #[test]
    fn test_parse_adb_devices_mixed_statuses() {
        let output = "\
List of devices attached
DEV001\tdevice
DEV002\toffline
DEV003\tunauthorized
DEV004\tdevice usb:1-2 product:foo model:bar

";
        let devices = parse_adb_devices(output);
        assert_eq!(devices.len(), 4);
        assert_eq!(devices[0].status, DeviceStatus::Online);
        assert_eq!(devices[1].status, DeviceStatus::Offline);
        assert_eq!(devices[2].status, DeviceStatus::Unauthorized);
        assert_eq!(devices[3].status, DeviceStatus::Online);
    }
}
