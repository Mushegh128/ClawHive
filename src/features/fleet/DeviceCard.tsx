import type { Device } from "../../lib/types";
import { stateLabel, stateBadgeColor } from "../../lib/types";

interface DeviceCardProps {
  device: Device;
}

export function DeviceCard({ device }: DeviceCardProps) {
  const label = stateLabel(device.state);
  const badgeColor = stateBadgeColor(device.state);

  return (
    <div
      data-testid={`device-card-${device.serial}`}
      className="bg-white rounded-lg shadow p-4 border border-gray-200"
    >
      <div className="flex items-center justify-between mb-2">
        <h3
          data-testid="device-model"
          className="font-semibold text-gray-900 truncate"
        >
          {device.model || device.serial}
        </h3>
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

        {device.battery_percent != null && (
          <div className="flex justify-between">
            <dt>Battery</dt>
            <dd data-testid="device-battery">
              {device.battery_percent}%{" "}
              {device.is_charging ? "⚡" : ""}
            </dd>
          </div>
        )}
      </dl>
    </div>
  );
}
