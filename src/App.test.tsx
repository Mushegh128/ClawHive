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
  });

  it("switches to wizard view when clicking Setup Wizard", async () => {
    render(<App />);
    fireEvent.click(screen.getByTestId("nav-wizard"));
    expect(screen.getByTestId("wizard")).toBeInTheDocument();
  });
});
