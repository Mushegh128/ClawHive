import { render, screen, waitFor, fireEvent } from "@testing-library/react";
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
    cpu_percent: null,
    ram_used_mb: null,
    ram_total_mb: null,
    openclaw_version: null,
    connection_method: "Usb",
    wifi_ip: null,
    ssh_port: 8022,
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

  it("shows action bar when devices are present", async () => {
    mockInvoke.mockResolvedValue([makeDevice()]);
    render(<FleetDashboard />);
    await waitFor(() => {
      expect(screen.getByTestId("fleet-action-bar")).toBeInTheDocument();
    });
    expect(screen.getByTestId("select-all-btn")).toBeInTheDocument();
    expect(screen.getByTestId("restart-all-btn")).toBeInTheDocument();
    expect(screen.getByTestId("stop-all-btn")).toBeInTheDocument();
    expect(screen.getByTestId("refresh-btn")).toBeInTheDocument();
  });

  it("selects a device via checkbox", async () => {
    mockInvoke.mockResolvedValue([
      makeDevice({ serial: "DEV001" }),
      makeDevice({ serial: "DEV002" }),
    ]);
    render(<FleetDashboard />);
    await waitFor(() => {
      expect(screen.getByTestId("fleet-grid")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId("device-select-DEV001"));
    expect(screen.getByTestId("selection-count")).toHaveTextContent(
      "1 selected"
    );
  });

  it("select all button selects all devices", async () => {
    mockInvoke.mockResolvedValue([
      makeDevice({ serial: "DEV001" }),
      makeDevice({ serial: "DEV002" }),
    ]);
    render(<FleetDashboard />);
    await waitFor(() => {
      expect(screen.getByTestId("fleet-grid")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId("select-all-btn"));
    expect(screen.getByTestId("selection-count")).toHaveTextContent(
      "2 selected"
    );
  });

  it("changes button labels when devices are selected", async () => {
    mockInvoke.mockResolvedValue([makeDevice({ serial: "DEV001" })]);
    render(<FleetDashboard />);
    await waitFor(() => {
      expect(screen.getByTestId("fleet-grid")).toBeInTheDocument();
    });

    // Before selection — "Restart All" / "Stop All"
    expect(screen.getByTestId("restart-all-btn")).toHaveTextContent(
      "Restart All"
    );
    expect(screen.getByTestId("stop-all-btn")).toHaveTextContent("Stop All");

    // Select a device
    fireEvent.click(screen.getByTestId("device-select-DEV001"));

    // After selection — "Restart Selected" / "Stop Selected"
    expect(screen.getByTestId("restart-all-btn")).toHaveTextContent(
      "Restart Selected"
    );
    expect(screen.getByTestId("stop-all-btn")).toHaveTextContent(
      "Stop Selected"
    );
  });

  it("deselect all after selecting all", async () => {
    mockInvoke.mockResolvedValue([
      makeDevice({ serial: "DEV001" }),
      makeDevice({ serial: "DEV002" }),
    ]);
    render(<FleetDashboard />);
    await waitFor(() => {
      expect(screen.getByTestId("fleet-grid")).toBeInTheDocument();
    });

    // Select all
    fireEvent.click(screen.getByTestId("select-all-btn"));
    expect(screen.getByTestId("select-all-btn")).toHaveTextContent(
      "Deselect All"
    );

    // Deselect all
    fireEvent.click(screen.getByTestId("select-all-btn"));
    expect(screen.queryByTestId("selection-count")).toBeNull();
  });
});
