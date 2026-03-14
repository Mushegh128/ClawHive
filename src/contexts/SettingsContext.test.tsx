import { render, screen, waitFor, act } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { SettingsProvider, useSettings } from "./SettingsContext";

const mockInvoke = vi.fn();

vi.mock("@tauri-apps/api/core", () => ({
  invoke: (...args: unknown[]) => mockInvoke(...args),
}));

/** Test component that exposes context values. */
function TestConsumer() {
  const { settings, resolvedTheme, loading } = useSettings();
  return (
    <div>
      <span data-testid="theme">{settings.theme}</span>
      <span data-testid="resolved">{resolvedTheme}</span>
      <span data-testid="channel">{settings.update_channel}</span>
      <span data-testid="first-launch">
        {settings.first_launch_done ? "done" : "pending"}
      </span>
      <span data-testid="loading">{loading ? "yes" : "no"}</span>
    </div>
  );
}

describe("SettingsContext", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockInvoke.mockImplementation((cmd: string) => {
      if (cmd === "get_settings") {
        return Promise.resolve({
          theme: "dark",
          update_channel: "beta",
          first_launch_done: true,
        });
      }
      return Promise.resolve(null);
    });
  });

  it("loads settings from backend on mount", async () => {
    render(
      <SettingsProvider>
        <TestConsumer />
      </SettingsProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId("loading")).toHaveTextContent("no");
    });

    expect(screen.getByTestId("theme")).toHaveTextContent("dark");
    expect(screen.getByTestId("channel")).toHaveTextContent("beta");
    expect(screen.getByTestId("first-launch")).toHaveTextContent("done");
    expect(mockInvoke).toHaveBeenCalledWith("get_settings");
  });

  it("resolves theme correctly for non-system theme", async () => {
    render(
      <SettingsProvider>
        <TestConsumer />
      </SettingsProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId("loading")).toHaveTextContent("no");
    });

    // Dark theme set explicitly — resolved should be "dark"
    expect(screen.getByTestId("resolved")).toHaveTextContent("dark");
  });

  it("resolves system theme to light when matchMedia returns false", async () => {
    mockInvoke.mockImplementation((cmd: string) => {
      if (cmd === "get_settings") {
        return Promise.resolve({
          theme: "system",
          update_channel: "stable",
          first_launch_done: false,
        });
      }
      return Promise.resolve(null);
    });

    render(
      <SettingsProvider>
        <TestConsumer />
      </SettingsProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId("loading")).toHaveTextContent("no");
    });

    // matchMedia mock returns matches: false (light)
    expect(screen.getByTestId("resolved")).toHaveTextContent("light");
  });

  it("uses defaults when backend call fails", async () => {
    mockInvoke.mockRejectedValue("backend unavailable");

    render(
      <SettingsProvider>
        <TestConsumer />
      </SettingsProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId("loading")).toHaveTextContent("no");
    });

    // Defaults: system, stable, first_launch_done = false
    expect(screen.getByTestId("theme")).toHaveTextContent("system");
    expect(screen.getByTestId("channel")).toHaveTextContent("stable");
    expect(screen.getByTestId("first-launch")).toHaveTextContent("pending");
  });

  it("saves settings via invoke when updateSettings is called", async () => {
    function UpdateButton() {
      const { updateSettings } = useSettings();
      return (
        <button
          data-testid="update-btn"
          onClick={() => updateSettings({ theme: "light" })}
        />
      );
    }

    render(
      <SettingsProvider>
        <TestConsumer />
        <UpdateButton />
      </SettingsProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId("loading")).toHaveTextContent("no");
    });

    await act(async () => {
      screen.getByTestId("update-btn").click();
    });

    await waitFor(() => {
      expect(mockInvoke).toHaveBeenCalledWith("save_app_settings", {
        settingsData: expect.objectContaining({ theme: "light" }),
      });
    });
  });

  it("applies dark class to document when resolved theme is dark", async () => {
    render(
      <SettingsProvider>
        <TestConsumer />
      </SettingsProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId("loading")).toHaveTextContent("no");
    });

    expect(document.documentElement.classList.contains("dark")).toBe(true);
  });
});
