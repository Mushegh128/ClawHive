import { render, screen, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { FleetDashboard } from "./FleetDashboard";
import type { Device } from "../../lib/types";

const mockInvoke = vi.fn();

vi.mock("@tauri-apps/api/core", () => ({
  invoke: (...args: unknown[]) => mockInvoke(...args),
}));

function makeDevice(overrides: Partial<Device> = {}): Device {
  return {
    serial: "DEV001",
    model: "Pixel 4",
    android_version: "12",
    arch: "arm64-v8a",
    state: { type: "AdbEnabled" },
    ip: null,
    openclaw_port: 18789,
    battery_percent: null,
    is_charging: null,
    temperature_c: null,
    ...overrides,
  };
}

describe("FleetDashboard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows loading state initially", () => {
    mockInvoke.mockReturnValue(new Promise(() => {})); // never resolves
    render(<FleetDashboard />);
    expect(screen.getByTestId("fleet-loading")).toBeInTheDocument();
  });

  it("shows empty state when no devices", async () => {
    mockInvoke.mockResolvedValue([]);
    render(<FleetDashboard />);
    await waitFor(() => {
      expect(screen.getByTestId("fleet-empty")).toBeInTheDocument();
    });
  });

  it("shows error state on failure", async () => {
    mockInvoke.mockRejectedValue("ADB binary not found");
    render(<FleetDashboard />);
    await waitFor(() => {
      expect(screen.getByTestId("fleet-error")).toBeInTheDocument();
    });
    expect(screen.getByText("ADB binary not found")).toBeInTheDocument();
  });

  it("renders device cards when devices are found", async () => {
    mockInvoke.mockResolvedValue([
      makeDevice({ serial: "DEV001", model: "Pixel 4" }),
      makeDevice({ serial: "DEV002", model: "Redmi Note 8" }),
    ]);
    render(<FleetDashboard />);
    await waitFor(() => {
      expect(screen.getByTestId("fleet-grid")).toBeInTheDocument();
    });
    expect(screen.getByTestId("device-card-DEV001")).toBeInTheDocument();
    expect(screen.getByTestId("device-card-DEV002")).toBeInTheDocument();
  });
});
