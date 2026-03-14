import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { ConfigEditor } from "./ConfigEditor";
import type { Device } from "../../lib/types";

const mockInvoke = vi.fn();

vi.mock("@tauri-apps/api/core", () => ({
  invoke: (...args: unknown[]) => mockInvoke(...args),
}));

// Mock CodeMirror — jsdom doesn't support the full editor
vi.mock("@uiw/react-codemirror", () => ({
  default: ({
    value,
    onChange,
  }: {
    value: string;
    onChange?: (val: string) => void;
  }) => (
    <textarea
      data-testid="codemirror-mock"
      value={value}
      onChange={(e) => onChange?.(e.target.value)}
    />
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

describe("ConfigEditor", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockInvoke.mockResolvedValue(null);
  });

  it("shows no-device message when no device selected", () => {
    render(<ConfigEditor device={null} />);
    expect(screen.getByTestId("config-no-device")).toBeInTheDocument();
  });

  it("renders editor with fetch and save buttons when device is selected", () => {
    render(<ConfigEditor device={makeDevice()} />);
    expect(screen.getByTestId("config-editor")).toBeInTheDocument();
    expect(screen.getByTestId("config-fetch")).toBeInTheDocument();
    expect(screen.getByTestId("config-save")).toBeInTheDocument();
  });

  it("save button is disabled when no changes", () => {
    render(<ConfigEditor device={makeDevice()} />);
    expect(screen.getByTestId("config-save")).toBeDisabled();
  });

  it("fetches config when fetch button is clicked", async () => {
    mockInvoke.mockResolvedValue('{"key": "value"}');

    render(<ConfigEditor device={makeDevice()} />);
    fireEvent.click(screen.getByTestId("config-fetch"));

    await waitFor(() => {
      expect(mockInvoke).toHaveBeenCalledWith("fetch_config", {
        serial: "DEV001",
        host: "127.0.0.1",
        port: 8022,
      });
    });

    await waitFor(() => {
      const editor = screen.getByTestId(
        "codemirror-mock"
      ) as HTMLTextAreaElement;
      expect(editor.value).toBe('{"key": "value"}');
    });
  });

  it("uses wifi_ip when available", async () => {
    mockInvoke.mockResolvedValue("{}");

    render(
      <ConfigEditor device={makeDevice({ wifi_ip: "192.168.1.50" })} />
    );
    fireEvent.click(screen.getByTestId("config-fetch"));

    await waitFor(() => {
      expect(mockInvoke).toHaveBeenCalledWith("fetch_config", {
        serial: "DEV001",
        host: "192.168.1.50",
        port: 8022,
      });
    });
  });

  it("shows error when fetch fails", async () => {
    mockInvoke.mockRejectedValue("Connection refused");

    render(<ConfigEditor device={makeDevice()} />);
    fireEvent.click(screen.getByTestId("config-fetch"));

    await waitFor(() => {
      expect(screen.getByTestId("config-error")).toHaveTextContent(
        "Connection refused"
      );
    });
  });

  it("shows invalid JSON indicator when content is invalid", async () => {
    mockInvoke.mockResolvedValue('{"key": "value"}');

    render(<ConfigEditor device={makeDevice()} />);

    // First fetch valid JSON
    fireEvent.click(screen.getByTestId("config-fetch"));
    await waitFor(() => {
      expect(screen.getByTestId("codemirror-mock")).toBeInTheDocument();
    });

    // Type invalid JSON
    fireEvent.change(screen.getByTestId("codemirror-mock"), {
      target: { value: "{invalid json" },
    });

    await waitFor(() => {
      expect(screen.getByTestId("config-invalid-json")).toBeInTheDocument();
    });
  });

  it("calls save_config when save button is clicked", async () => {
    mockInvoke.mockImplementation((cmd: string) => {
      if (cmd === "fetch_config") return Promise.resolve('{"old": true}');
      return Promise.resolve(null);
    });

    render(<ConfigEditor device={makeDevice()} />);

    // Fetch first
    fireEvent.click(screen.getByTestId("config-fetch"));
    await waitFor(() => {
      const editor = screen.getByTestId(
        "codemirror-mock"
      ) as HTMLTextAreaElement;
      expect(editor.value).toBe('{"old": true}');
    });

    // Edit content
    fireEvent.change(screen.getByTestId("codemirror-mock"), {
      target: { value: '{"new": true}' },
    });

    // Save should be enabled now
    await waitFor(() => {
      expect(screen.getByTestId("config-save")).not.toBeDisabled();
    });

    fireEvent.click(screen.getByTestId("config-save"));

    await waitFor(() => {
      expect(mockInvoke).toHaveBeenCalledWith("save_config", {
        serial: "DEV001",
        host: "127.0.0.1",
        port: 8022,
        content: '{"new": true}',
      });
    });
  });

  it("shows saved indicator after successful save", async () => {
    mockInvoke.mockImplementation((cmd: string) => {
      if (cmd === "fetch_config") return Promise.resolve('{"old": true}');
      return Promise.resolve(null);
    });

    render(<ConfigEditor device={makeDevice()} />);

    // Fetch, edit, save
    fireEvent.click(screen.getByTestId("config-fetch"));
    await waitFor(() => {
      expect(
        (screen.getByTestId("codemirror-mock") as HTMLTextAreaElement).value
      ).toBe('{"old": true}');
    });

    fireEvent.change(screen.getByTestId("codemirror-mock"), {
      target: { value: '{"updated": true}' },
    });

    fireEvent.click(screen.getByTestId("config-save"));

    await waitFor(() => {
      expect(screen.getByTestId("config-saved")).toBeInTheDocument();
    });
  });
});
