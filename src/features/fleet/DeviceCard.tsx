import type { Device } from "../../lib/types";
import { stateLabel, stateBadgeColor } from "../../lib/types";

interface DeviceCardProps {
  device: Device;
  selected?: boolean;
  onSelect?: (serial: string) => void;
}

export function DeviceCard({ device, selected, onSelect }: DeviceCardProps) {
  const label = stateLabel(device.state);
  const badgeColor = stateBadgeColor(device.state);
  const tempWarning =
    device.temperature_c != null && device.temperature_c > 45;
  const batteryWarning =
    device.battery_percent != null &&
    device.battery_percent < 20 &&
    !device.is_charging;

  return (
    <div
      data-testid={`device-card-${device.serial}`}
      className={`bg-white rounded-lg shadow p-4 border-2 ${
        selected ? "border-blue-500" : "border-gray-200"
      }`}
    >
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          {onSelect && (
            <input
              data-testid={`device-select-${device.serial}`}
              type="checkbox"
              checked={selected}
              onChange={() => onSelect(device.serial)}
              className="rounded border-gray-300"
            />
          )}
          <h3
            data-testid="device-model"
            className="font-semibold text-gray-900 truncate"
          >
            {device.model || device.serial}
          </h3>
        </div>
        <span
          data-testid="device-state-badge"
          className={`text-xs font-medium px-2 py-0.5 rounded-full ${badgeColor}`}
        >
          {label}
        </span>
      </div>

      <dl className="text-sm text-gray-500 space-y-1">
        <div className="flex justify-between">
          <dt>Serial</dt>
          <dd data-testid="device-serial" className="font-mono text-gray-700">
            {device.serial}
          </dd>
        </div>

        {device.android_version && (
          <div className="flex justify-between">
            <dt>Android</dt>
            <dd data-testid="device-android">{device.android_version}</dd>
          </div>
        )}

        {device.arch && (
          <div className="flex justify-between">
            <dt>Arch</dt>
            <dd data-testid="device-arch">{device.arch}</dd>
          </div>
        )}

        {device.cpu_percent != null && (
          <div className="flex justify-between">
            <dt>CPU</dt>
            <dd data-testid="device-cpu">{device.cpu_percent.toFixed(1)}%</dd>
          </div>
        )}

        {device.ram_used_mb != null && device.ram_total_mb != null && (
          <div className="flex justify-between">
            <dt>RAM</dt>
            <dd data-testid="device-ram">
              {device.ram_used_mb} / {device.ram_total_mb} MB
            </dd>
          </div>
        )}

        {device.battery_percent != null && (
          <div className="flex justify-between">
            <dt>Battery</dt>
            <dd
              data-testid="device-battery"
              className={batteryWarning ? "text-red-600 font-medium" : ""}
            >
              {device.battery_percent}%{" "}
              {device.is_charging ? "⚡" : ""}
            </dd>
          </div>
        )}

        {device.temperature_c != null && (
          <div className="flex justify-between">
            <dt>Temp</dt>
            <dd
              data-testid="device-temp"
              className={tempWarning ? "text-red-600 font-medium" : ""}
            >
              {device.temperature_c.toFixed(1)}°C
            </dd>
          </div>
        )}
      </dl>
    </div>
  );
}
