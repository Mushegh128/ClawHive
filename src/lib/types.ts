/** Device state — matches the Rust DeviceState enum serialization. */
export type DeviceState =
  | { type: "Connected" }
  | { type: "Unauthorized" }
  | { type: "AdbEnabled" }
  | { type: "Installing" }
  | { type: "Ready" }
  | { type: "Error"; message: string }
  | { type: "Offline" };

/** How the device is connected to the host. */
export type ConnectionMethod = "Usb" | "Wifi";

/** A device in the fleet — matches the Rust Device struct serialization. */
export interface Device {
  serial: string;
  model: string;
  android_version: string;
  arch: string;
  state: DeviceState;
  ip: string | null;
  openclaw_port: number;
  battery_percent: number | null;
  is_charging: boolean | null;
  temperature_c: number | null;
  cpu_percent: number | null;
  ram_used_mb: number | null;
  ram_total_mb: number | null;
  openclaw_version: string | null;
  connection_method: ConnectionMethod;
  wifi_ip: string | null;
  ssh_port: number;
}

/** Info returned when opening an SSH terminal session. */
export interface SshSessionInfo {
  session_id: string;
  event_name: string;
}

/** Map DeviceState to a display label. */
export function stateLabel(state: DeviceState): string {
  switch (state.type) {
    case "Connected":
      return "Connected";
    case "Unauthorized":
      return "Unauthorized";
    case "AdbEnabled":
      return "ADB Ready";
    case "Installing":
      return "Installing...";
    case "Ready":
      return "Ready";
    case "Error":
      return `Error: ${state.message}`;
    case "Offline":
      return "Offline";
  }
}

/** Map DeviceState to a Tailwind color class for the badge. */
export function stateBadgeColor(state: DeviceState): string {
  switch (state.type) {
    case "Connected":
      return "bg-gray-200 text-gray-700";
    case "Unauthorized":
      return "bg-orange-200 text-orange-800";
    case "AdbEnabled":
      return "bg-blue-200 text-blue-800";
    case "Installing":
      return "bg-yellow-200 text-yellow-800";
    case "Ready":
      return "bg-green-200 text-green-800";
    case "Error":
      return "bg-red-200 text-red-800";
    case "Offline":
      return "bg-gray-300 text-gray-500";
  }
}
