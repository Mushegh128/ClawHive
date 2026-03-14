import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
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
});
