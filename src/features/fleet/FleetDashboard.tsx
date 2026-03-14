import { useState, useCallback } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useDevices } from "../../hooks/useDevices";
import { DeviceCard } from "./DeviceCard";

export function FleetDashboard() {
  const { devices, error, loading, refetch } = useDevices();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [actionLoading, setActionLoading] = useState(false);

  const toggleSelect = useCallback((serial: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(serial)) next.delete(serial);
      else next.add(serial);
      return next;
    });
  }, []);

  const selectAll = useCallback(() => {
    setSelected(new Set(devices.map((d) => d.serial)));
  }, [devices]);

  const selectNone = useCallback(() => {
    setSelected(new Set());
  }, []);

  const runBatchAction = useCallback(
    async (command: string) => {
      setActionLoading(true);
      try {
        if (selected.size === 0) {
          await invoke(command);
        } else {
          for (const serial of selected) {
            await invoke(command.replace("_all", "_device"), { serial });
          }
        }
        await refetch();
      } finally {
        setActionLoading(false);
      }
    },
    [selected, refetch],
  );

  if (loading) {
    return (
      <div
        data-testid="fleet-loading"
        className="text-center text-gray-500 py-12"
      >
        Scanning for devices...
      </div>
    );
  }

  if (error) {
    return (
      <div data-testid="fleet-error" className="text-center py-12">
        <p className="text-red-600 font-medium">Could not detect devices</p>
        <p className="text-sm text-gray-500 mt-1">{error}</p>
      </div>
    );
  }

  if (devices.length === 0) {
    return (
      <div
        data-testid="fleet-empty"
        className="text-center text-gray-500 py-12"
      >
        No devices connected. Plug in an Android phone via USB.
      </div>
    );
  }

  const hasSelection = selected.size > 0;
  const allSelected = selected.size === devices.length;

  return (
    <div>
      {/* Action bar */}
      <div
        data-testid="fleet-action-bar"
        className="flex items-center gap-3 mb-4"
      >
        <button
          data-testid="select-all-btn"
          onClick={allSelected ? selectNone : selectAll}
          className="text-sm text-blue-600 hover:underline"
        >
          {allSelected ? "Deselect All" : "Select All"}
        </button>

        {hasSelection && (
          <span data-testid="selection-count" className="text-sm text-gray-500">
            {selected.size} selected
          </span>
        )}

        <div className="ml-auto flex gap-2">
          <button
            data-testid="restart-all-btn"
            onClick={() => runBatchAction("restart_all")}
            disabled={actionLoading}
            className="px-3 py-1 text-sm bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50"
          >
            {hasSelection ? "Restart Selected" : "Restart All"}
          </button>
          <button
            data-testid="stop-all-btn"
            onClick={() => runBatchAction("stop_all")}
            disabled={actionLoading}
            className="px-3 py-1 text-sm bg-red-600 text-white rounded hover:bg-red-700 disabled:opacity-50"
          >
            {hasSelection ? "Stop Selected" : "Stop All"}
          </button>
          <button
            data-testid="refresh-btn"
            onClick={() => refetch()}
            className="px-3 py-1 text-sm bg-gray-200 text-gray-700 rounded hover:bg-gray-300"
          >
            Refresh
          </button>
        </div>
      </div>

      {/* Device grid */}
      <div
        data-testid="fleet-grid"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
      >
        {devices.map((device) => (
          <DeviceCard
            key={device.serial}
            device={device}
            selected={selected.has(device.serial)}
            onSelect={toggleSelect}
          />
        ))}
      </div>
    </div>
  );
}
