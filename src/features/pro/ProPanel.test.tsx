import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { ProPanel } from "./ProPanel";
import type { Device } from "../../lib/types";

const mockInvoke = vi.fn();
const mockListen = vi.fn();

vi.mock("@tauri-apps/api/core", () => ({
  invoke: (...args: unknown[]) => mockInvoke(...args),
}));

vi.mock("@tauri-apps/api/event", () => ({
  listen: (...args: unknown[]) => mockListen(...args),
}));

// Mock xterm.js
vi.mock("@xterm/xterm", () => {
  const Terminal = vi.fn().mockImplementation(() => ({
    loadAddon: vi.fn(),
    open: vi.fn(),
    write: vi.fn(),
    onData: vi.fn(),
    onResize: vi.fn(),
    dispose: vi.fn(),
  }));
  return { Terminal };
});

vi.mock("@xterm/addon-fit", () => ({
  FitAddon: vi.fn().mockImplementation(() => ({
    fit: vi.fn(),
  })),
}));

vi.mock("@xterm/addon-web-links", () => ({
  WebLinksAddon: vi.fn().mockImplementation(() => ({})),
}));

vi.mock("@xterm/xterm/css/xterm.css", () => ({}));

// Mock CodeMirror for Config tab
vi.mock("@uiw/react-codemirror", () => ({
  default: ({ value }: { value: string }) => (
    <textarea data-testid="codemirror-mock" value={value} readOnly />
  ),
}));

vi.mock("@codemirror/lang-json", () => ({
  json: vi.fn(() => []),
}));

function makeDevice(overrides: Partial<Device> = {}): Device {
  return {
    serial: "DEV001",
    model: "Pixel 4",
    android_version: "12",
    arch: "arm64-v8a",
    state: { type: "Ready" },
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

describe("ProPanel", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockInvoke.mockImplementation((cmd: string) => {
      if (cmd === "list_devices") return Promise.resolve([]);
      return Promise.resolve(null);
    });
    mockListen.mockResolvedValue(() => {});
  });

  it("renders the pro panel", async () => {
    render(<ProPanel />);
    await waitFor(() => {
      expect(screen.getByTestId("pro-panel")).toBeInTheDocument();
    });
  });

  it("shows device selector", async () => {
    render(<ProPanel />);
    await waitFor(() => {
      expect(screen.getByTestId("pro-device-select")).toBeInTheDocument();
    });
  });

  it("shows open terminal button", async () => {
    render(<ProPanel />);
    await waitFor(() => {
      expect(screen.getByTestId("pro-open-terminal")).toBeInTheDocument();
    });
  });

  it("disables open terminal button when no device selected", async () => {
    render(<ProPanel />);
    await waitFor(() => {
      expect(screen.getByTestId("pro-open-terminal")).toBeDisabled();
    });
  });

  it("populates device dropdown with ready devices", async () => {
    mockInvoke.mockImplementation((cmd: string) => {
      if (cmd === "list_devices") {
        return Promise.resolve([
          makeDevice({ serial: "DEV001", model: "Pixel 4" }),
          makeDevice({
            serial: "DEV002",
            model: "Redmi Note",
            state: { type: "AdbEnabled" },
          }),
          makeDevice({
            serial: "DEV003",
            model: "Offline Phone",
            state: { type: "Offline" },
          }),
        ]);
      }
      return Promise.resolve(null);
    });

    render(<ProPanel />);
    await waitFor(() => {
      const select = screen.getByTestId(
        "pro-device-select"
      ) as HTMLSelectElement;
      // Should have default option + 2 eligible devices (Ready + AdbEnabled, not Offline)
      expect(select.options.length).toBe(3);
    });
  });

  it("enables open terminal button when device is selected", async () => {
    mockInvoke.mockImplementation((cmd: string) => {
      if (cmd === "list_devices") {
        return Promise.resolve([makeDevice()]);
      }
      return Promise.resolve(null);
    });

    render(<ProPanel />);

    // Wait for devices to load (option appears in select)
    await waitFor(() => {
      expect(screen.getByText(/Pixel 4/)).toBeInTheDocument();
    });

    // Now select the device
    fireEvent.change(screen.getByTestId("pro-device-select"), {
      target: { value: "DEV001" },
    });

    await waitFor(() => {
      expect(screen.getByTestId("pro-open-terminal")).not.toBeDisabled();
    });
  });

  it("calls ssh_open when open terminal is clicked", async () => {
    mockInvoke.mockImplementation((cmd: string) => {
      if (cmd === "list_devices") {
        return Promise.resolve([makeDevice({ wifi_ip: "192.168.1.105" })]);
      }
      if (cmd === "ssh_open") {
        return Promise.resolve({
          session_id: "test-session-id",
          event_name: "ssh-output-test-session-id",
        });
      }
      return Promise.resolve(null);
    });

    render(<ProPanel />);

    // Wait for devices to load
    await waitFor(() => {
      expect(screen.getByText(/Pixel 4/)).toBeInTheDocument();
    });

    // Select device
    fireEvent.change(screen.getByTestId("pro-device-select"), {
      target: { value: "DEV001" },
    });

    // Click open terminal
    await waitFor(() => {
      expect(screen.getByTestId("pro-open-terminal")).not.toBeDisabled();
    });

    fireEvent.click(screen.getByTestId("pro-open-terminal"));

    await waitFor(() => {
      expect(mockInvoke).toHaveBeenCalledWith("ssh_open", {
        serial: "DEV001",
        host: "192.168.1.105",
        port: 8022,
      });
    });
  });

  it("shows disconnected state in terminal area initially", async () => {
    render(<ProPanel />);
    await waitFor(() => {
      expect(
        screen.getByTestId("ssh-console-disconnected")
      ).toBeInTheDocument();
    });
  });

  it("shows tab switcher with terminal and config tabs", async () => {
    render(<ProPanel />);
    await waitFor(() => {
      expect(screen.getByTestId("pro-tab-terminal")).toBeInTheDocument();
      expect(screen.getByTestId("pro-tab-config")).toBeInTheDocument();
    });
  });

  it("switches to config tab when clicked", async () => {
    render(<ProPanel />);

    await waitFor(() => {
      expect(screen.getByTestId("pro-tab-config")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId("pro-tab-config"));

    await waitFor(() => {
      expect(screen.getByTestId("config-no-device")).toBeInTheDocument();
    });
  });

  it("shows config editor with device when config tab and device selected", async () => {
    mockInvoke.mockImplementation((cmd: string) => {
      if (cmd === "list_devices") {
        return Promise.resolve([makeDevice()]);
      }
      return Promise.resolve(null);
    });

    render(<ProPanel />);

    // Wait for devices
    await waitFor(() => {
      expect(screen.getByText(/Pixel 4/)).toBeInTheDocument();
    });

    // Select device
    fireEvent.change(screen.getByTestId("pro-device-select"), {
      target: { value: "DEV001" },
    });

    // Switch to config tab
    fireEvent.click(screen.getByTestId("pro-tab-config"));

    await waitFor(() => {
      expect(screen.getByTestId("config-editor")).toBeInTheDocument();
    });
  });
});
