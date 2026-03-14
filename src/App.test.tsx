import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import App from "./App";

// Mock Tauri APIs
vi.mock("@tauri-apps/api/core", () => ({
  invoke: vi.fn().mockResolvedValue([]),
}));

vi.mock("@tauri-apps/api/event", () => ({
  listen: vi.fn().mockResolvedValue(() => {}),
}));

// Mock xterm.js for Pro panel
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
  FitAddon: vi.fn().mockImplementation(() => ({ fit: vi.fn() })),
}));

vi.mock("@xterm/addon-web-links", () => ({
  WebLinksAddon: vi.fn().mockImplementation(() => ({})),
}));

vi.mock("@xterm/xterm/css/xterm.css", () => ({}));

describe("App", () => {
  it("renders the app title", () => {
    render(<App />);
    expect(screen.getByText("ClawHive")).toBeInTheDocument();
  });

  it("renders the subtitle", () => {
    render(<App />);
    expect(
      screen.getByText("Connect your Android phones to get started")
    ).toBeInTheDocument();
  });

  it("shows fleet view by default", () => {
    render(<App />);
    expect(screen.getByTestId("nav-fleet")).toBeInTheDocument();
    expect(screen.getByTestId("nav-wizard")).toBeInTheDocument();
    expect(screen.getByTestId("nav-pro")).toBeInTheDocument();
  });

  it("switches to wizard view when clicking Setup Wizard", async () => {
    render(<App />);
    fireEvent.click(screen.getByTestId("nav-wizard"));
    expect(screen.getByTestId("wizard")).toBeInTheDocument();
  });

  it("switches to pro view when clicking Pro", async () => {
    render(<App />);
    fireEvent.click(screen.getByTestId("nav-pro"));
    expect(screen.getByTestId("pro-panel")).toBeInTheDocument();
  });
});
