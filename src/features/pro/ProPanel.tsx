import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { Device } from "../../lib/types";
import { useSshSession } from "../../hooks/useSshSession";
import { SshConsole } from "./SshConsole";

export function ProPanel() {
  const [devices, setDevices] = useState<Device[]>([]);
  const [selectedSerial, setSelectedSerial] = useState<string | null>(null);
  const ssh = useSshSession();

  // Fetch devices on mount
  useEffect(() => {
    const fetchDevices = async () => {
      try {
        const result = await invoke<Device[]>("list_devices");
        setDevices(result);
      } catch {
        // Devices will be empty
      }
    };
    fetchDevices();
    const interval = setInterval(fetchDevices, 5000);
    return () => clearInterval(interval);
  }, []);

  const readyDevices = devices.filter(
    (d) => d.state.type === "Ready" || d.state.type === "AdbEnabled"
  );

  const selectedDevice = devices.find((d) => d.serial === selectedSerial);

  const handleOpenTerminal = async () => {
    if (!selectedDevice) return;

    // Use WiFi IP if available, otherwise fall back to localhost (USB forward)
    const host = selectedDevice.wifi_ip ?? "127.0.0.1";
    const port = selectedDevice.ssh_port;

    await ssh.open(selectedDevice.serial, host, port);
  };

  const handleDisconnect = async () => {
    await ssh.close();
  };

  return (
    <div data-testid="pro-panel" className="flex flex-col h-[calc(100vh-120px)]">
      {/* Toolbar */}
      <div
        data-testid="pro-toolbar"
        className="flex items-center gap-3 px-4 py-3 bg-white border-b border-gray-200"
      >
        <label className="text-sm font-medium text-gray-700">Device:</label>
        <select
          data-testid="pro-device-select"
          value={selectedSerial ?? ""}
          onChange={(e) => setSelectedSerial(e.target.value || null)}
          className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm bg-white"
        >
          <option value="">Select a device...</option>
          {readyDevices.map((d) => (
            <option key={d.serial} value={d.serial}>
              {d.model || d.serial} ({d.serial})
            </option>
          ))}
        </select>

        {!ssh.connected ? (
          <button
            data-testid="pro-open-terminal"
            onClick={handleOpenTerminal}
            disabled={!selectedSerial || ssh.connecting}
            className="px-4 py-1.5 bg-green-600 text-white text-sm rounded-lg disabled:opacity-50 hover:bg-green-700"
          >
            {ssh.connecting ? "Connecting..." : "Open Terminal"}
          </button>
        ) : (
          <button
            data-testid="pro-disconnect"
            onClick={handleDisconnect}
            className="px-4 py-1.5 bg-red-600 text-white text-sm rounded-lg hover:bg-red-700"
          >
            Disconnect
          </button>
        )}

        {ssh.connected && (
          <span
            data-testid="pro-status"
            className="text-xs text-green-600 font-medium"
          >
            Connected
          </span>
        )}
      </div>

      {/* Terminal area */}
      <div className="flex-1 min-h-0">
        <SshConsole
          connected={ssh.connected}
          connecting={ssh.connecting}
          error={ssh.error}
          onInput={ssh.write}
          onResize={ssh.resize}
          onDataRef={ssh.onData}
        />
      </div>
    </div>
  );
}
