import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { Wizard } from "./Wizard";

const mockInvoke = vi.fn();
const mockListen = vi.fn();

vi.mock("@tauri-apps/api/core", () => ({
  invoke: (...args: unknown[]) => mockInvoke(...args),
}));

vi.mock("@tauri-apps/api/event", () => ({
  listen: (...args: unknown[]) => mockListen(...args),
}));

describe("Wizard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Default: list_devices returns empty (no device connected)
    mockInvoke.mockImplementation((cmd: string) => {
      if (cmd === "list_devices") return Promise.resolve([]);
      return Promise.resolve(null);
    });
    // Mock listen to return an unlisten function
    mockListen.mockResolvedValue(() => {});
  });

  it("shows wizard step 1 (connect) on first render", async () => {
    render(<Wizard />);
    await waitFor(() => {
      expect(screen.getByTestId("wizard-step-connect")).toBeInTheDocument();
    });
  });

  it("shows USB debugging instructions", async () => {
    render(<Wizard />);
    await waitFor(() => {
      expect(screen.getByText("USB debugging")).toBeInTheDocument();
    });
  });

  it("shows waiting message when no device", async () => {
    render(<Wizard />);
    await waitFor(() => {
      expect(screen.getByText(/Waiting for device/)).toBeInTheDocument();
    });
  });

  it("advances to API key step when device is detected", async () => {
    mockInvoke.mockImplementation((cmd: string) => {
      if (cmd === "list_devices") {
        return Promise.resolve([
          {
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
          },
        ]);
      }
      return Promise.resolve(null);
    });

    render(<Wizard />);
    await waitFor(() => {
      expect(screen.getByTestId("wizard-step-apikey")).toBeInTheDocument();
    });
  });

  it("shows device name when detected", async () => {
    mockInvoke.mockImplementation((cmd: string) => {
      if (cmd === "list_devices") {
        return Promise.resolve([
          {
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
          },
        ]);
      }
      return Promise.resolve(null);
    });

    render(<Wizard />);
    await waitFor(() => {
      expect(screen.getByText("Pixel 4")).toBeInTheDocument();
    });
  });

  it("disables install button when API key is empty", async () => {
    mockInvoke.mockImplementation((cmd: string) => {
      if (cmd === "list_devices") {
        return Promise.resolve([
          {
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
          },
        ]);
      }
      return Promise.resolve(null);
    });

    render(<Wizard />);
    await waitFor(() => {
      const btn = screen.getByTestId("install-button");
      expect(btn).toBeDisabled();
    });
  });

  it("enables install button when API key is entered", async () => {
    mockInvoke.mockImplementation((cmd: string) => {
      if (cmd === "list_devices") {
        return Promise.resolve([
          {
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
          },
        ]);
      }
      return Promise.resolve(null);
    });

    render(<Wizard />);
    await waitFor(() => {
      expect(screen.getByTestId("apikey-input")).toBeInTheDocument();
    });

    fireEvent.change(screen.getByTestId("apikey-input"), {
      target: { value: "sk-test-key" },
    });

    expect(screen.getByTestId("install-button")).not.toBeDisabled();
  });

  it("calls start_install when install button is clicked", async () => {
    mockInvoke.mockImplementation((cmd: string) => {
      if (cmd === "list_devices") {
        return Promise.resolve([
          {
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
          },
        ]);
      }
      if (cmd === "start_install") {
        return Promise.resolve({
          serial: "DEV001",
          step: "Done",
          label: "Done",
          percent: 100,
          log: "",
          done: true,
          error: null,
        });
      }
      return Promise.resolve(null);
    });

    render(<Wizard />);
    await waitFor(() => {
      expect(screen.getByTestId("apikey-input")).toBeInTheDocument();
    });

    fireEvent.change(screen.getByTestId("apikey-input"), {
      target: { value: "sk-test-key" },
    });
    fireEvent.click(screen.getByTestId("install-button"));

    await waitFor(() => {
      expect(mockInvoke).toHaveBeenCalledWith("start_install", {
        serial: "DEV001",
        apiKey: "sk-test-key",
      });
    });
  });
});
