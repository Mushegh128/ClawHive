import { useDevices } from "../../hooks/useDevices";
import { DeviceCard } from "./DeviceCard";

export function FleetDashboard() {
  const { devices, error, loading } = useDevices();

  if (loading) {
    return (
      <div data-testid="fleet-loading" className="text-center text-gray-500 py-12">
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
      <div data-testid="fleet-empty" className="text-center text-gray-500 py-12">
        No devices connected. Plug in an Android phone via USB.
      </div>
    );
  }

  return (
    <div
      data-testid="fleet-grid"
      className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
    >
      {devices.map((device) => (
        <DeviceCard key={device.serial} device={device} />
      ))}
    </div>
  );
}
