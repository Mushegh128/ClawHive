import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import { DeviceCard } from "./DeviceCard";
import type { Device } from "../../lib/types";

function makeDevice(overrides: Partial<Device> = {}): Device {
  return {
    serial: "emulator-5554",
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

describe("DeviceCard", () => {
  it("renders device model and serial", () => {
    render(<DeviceCard device={makeDevice()} />);
    expect(screen.getByTestId("device-model")).toHaveTextContent("Pixel 4");
    expect(screen.getByTestId("device-serial")).toHaveTextContent(
      "emulator-5554"
    );
  });

  it("shows serial as title when model is empty", () => {
    render(<DeviceCard device={makeDevice({ model: "" })} />);
    expect(screen.getByTestId("device-model")).toHaveTextContent(
      "emulator-5554"
    );
  });

  it("shows ADB Ready badge for AdbEnabled state", () => {
    render(<DeviceCard device={makeDevice({ state: { type: "AdbEnabled" } })} />);
    expect(screen.getByTestId("device-state-badge")).toHaveTextContent(
      "ADB Ready"
    );
  });

  it("shows Ready badge with green color", () => {
    render(<DeviceCard device={makeDevice({ state: { type: "Ready" } })} />);
    const badge = screen.getByTestId("device-state-badge");
    expect(badge).toHaveTextContent("Ready");
    expect(badge.className).toContain("bg-green-200");
  });

  it("shows Error badge with error message", () => {
    render(
      <DeviceCard
        device={makeDevice({ state: { type: "Error", message: "install failed" } })}
      />
    );
    expect(screen.getByTestId("device-state-badge")).toHaveTextContent(
      "Error: install failed"
    );
  });

  it("shows Unauthorized badge with orange color", () => {
    render(
      <DeviceCard device={makeDevice({ state: { type: "Unauthorized" } })} />
    );
    const badge = screen.getByTestId("device-state-badge");
    expect(badge).toHaveTextContent("Unauthorized");
    expect(badge.className).toContain("bg-orange-200");
  });

  it("shows Offline badge with gray color", () => {
    render(<DeviceCard device={makeDevice({ state: { type: "Offline" } })} />);
    const badge = screen.getByTestId("device-state-badge");
    expect(badge).toHaveTextContent("Offline");
    expect(badge.className).toContain("bg-gray-300");
  });

  it("shows battery info when available", () => {
    render(
      <DeviceCard
        device={makeDevice({ battery_percent: 75, is_charging: true })}
      />
    );
    expect(screen.getByTestId("device-battery")).toHaveTextContent("75%");
  });

  it("hides battery info when not available", () => {
    render(<DeviceCard device={makeDevice()} />);
    expect(screen.queryByTestId("device-battery")).toBeNull();
  });

  it("shows android version", () => {
    render(<DeviceCard device={makeDevice()} />);
    expect(screen.getByTestId("device-android")).toHaveTextContent("12");
  });

  it("shows architecture", () => {
    render(<DeviceCard device={makeDevice()} />);
    expect(screen.getByTestId("device-arch")).toHaveTextContent("arm64-v8a");
  });

  // -- Phase 3 new tests --

  it("shows CPU percentage when available", () => {
    render(<DeviceCard device={makeDevice({ cpu_percent: 42.5 })} />);
    expect(screen.getByTestId("device-cpu")).toHaveTextContent("42.5%");
  });

  it("hides CPU info when not available", () => {
    render(<DeviceCard device={makeDevice()} />);
    expect(screen.queryByTestId("device-cpu")).toBeNull();
  });

  it("shows RAM usage when available", () => {
    render(
      <DeviceCard device={makeDevice({ ram_used_mb: 1900, ram_total_mb: 3814 })} />
    );
    expect(screen.getByTestId("device-ram")).toHaveTextContent("1900 / 3814 MB");
  });

  it("hides RAM info when not available", () => {
    render(<DeviceCard device={makeDevice()} />);
    expect(screen.queryByTestId("device-ram")).toBeNull();
  });

  it("shows temperature when available", () => {
    render(<DeviceCard device={makeDevice({ temperature_c: 35.0 })} />);
    expect(screen.getByTestId("device-temp")).toHaveTextContent("35.0°C");
  });

  it("hides temperature when not available", () => {
    render(<DeviceCard device={makeDevice()} />);
    expect(screen.queryByTestId("device-temp")).toBeNull();
  });

  it("shows temperature warning when above 45°C", () => {
    render(<DeviceCard device={makeDevice({ temperature_c: 48.5 })} />);
    const temp = screen.getByTestId("device-temp");
    expect(temp.className).toContain("text-red-600");
  });

  it("does not show temperature warning at normal temp", () => {
    render(<DeviceCard device={makeDevice({ temperature_c: 35.0 })} />);
    const temp = screen.getByTestId("device-temp");
    expect(temp.className).not.toContain("text-red-600");
  });

  it("shows battery warning when low and not charging", () => {
    render(
      <DeviceCard
        device={makeDevice({ battery_percent: 15, is_charging: false })}
      />
    );
    const battery = screen.getByTestId("device-battery");
    expect(battery.className).toContain("text-red-600");
  });

  it("does not show battery warning when low but charging", () => {
    render(
      <DeviceCard
        device={makeDevice({ battery_percent: 15, is_charging: true })}
      />
    );
    const battery = screen.getByTestId("device-battery");
    expect(battery.className).not.toContain("text-red-600");
  });

  it("shows charging indicator", () => {
    render(
      <DeviceCard
        device={makeDevice({ battery_percent: 50, is_charging: true })}
      />
    );
    expect(screen.getByTestId("device-battery")).toHaveTextContent("50% ⚡");
  });

  it("shows checkbox when onSelect is provided", () => {
    const onSelect = vi.fn();
    render(
      <DeviceCard device={makeDevice()} selected={false} onSelect={onSelect} />
    );
    expect(
      screen.getByTestId("device-select-emulator-5554")
    ).toBeInTheDocument();
  });

  it("hides checkbox when onSelect is not provided", () => {
    render(<DeviceCard device={makeDevice()} />);
    expect(
      screen.queryByTestId("device-select-emulator-5554")
    ).toBeNull();
  });

  it("calls onSelect when checkbox is toggled", () => {
    const onSelect = vi.fn();
    render(
      <DeviceCard device={makeDevice()} selected={false} onSelect={onSelect} />
    );
    fireEvent.click(screen.getByTestId("device-select-emulator-5554"));
    expect(onSelect).toHaveBeenCalledWith("emulator-5554");
  });

  it("highlights border when selected", () => {
    const onSelect = vi.fn();
    render(
      <DeviceCard device={makeDevice()} selected={true} onSelect={onSelect} />
    );
    const card = screen.getByTestId("device-card-emulator-5554");
    expect(card.className).toContain("border-blue-500");
  });
});
