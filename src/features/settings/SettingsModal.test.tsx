import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { SettingsModal } from "./SettingsModal";
import { SettingsProvider } from "../../contexts/SettingsContext";

const mockInvoke = vi.fn();

vi.mock("@tauri-apps/api/core", () => ({
  invoke: (...args: unknown[]) => mockInvoke(...args),
}));

function renderWithSettings(open: boolean, onClose = vi.fn()) {
  return render(
    <SettingsProvider>
      <SettingsModal open={open} onClose={onClose} />
    </SettingsProvider>
  );
}

describe("SettingsModal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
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
  });

  it("renders nothing when closed", () => {
    renderWithSettings(false);
    expect(screen.queryByTestId("settings-modal")).not.toBeInTheDocument();
  });

  it("renders modal when open", () => {
    renderWithSettings(true);
    expect(screen.getByTestId("settings-modal")).toBeInTheDocument();
    expect(screen.getByText("Settings")).toBeInTheDocument();
  });

  it("shows theme selector with all options", () => {
    renderWithSettings(true);
    expect(screen.getByTestId("theme-light")).toBeInTheDocument();
    expect(screen.getByTestId("theme-dark")).toBeInTheDocument();
    expect(screen.getByTestId("theme-system")).toBeInTheDocument();
  });

  it("shows update channel selector", () => {
    renderWithSettings(true);
    expect(screen.getByTestId("channel-stable")).toBeInTheDocument();
    expect(screen.getByTestId("channel-beta")).toBeInTheDocument();
  });

  it("calls onClose when close button is clicked", () => {
    const onClose = vi.fn();
    renderWithSettings(true, onClose);
    fireEvent.click(screen.getByTestId("settings-close"));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("calls onClose when clicking overlay backdrop", () => {
    const onClose = vi.fn();
    renderWithSettings(true, onClose);
    fireEvent.click(screen.getByTestId("settings-overlay"));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("changes theme when a theme button is clicked", async () => {
    renderWithSettings(true);

    fireEvent.click(screen.getByTestId("theme-dark"));

    await waitFor(() => {
      expect(mockInvoke).toHaveBeenCalledWith("save_app_settings", {
        settingsData: expect.objectContaining({ theme: "dark" }),
      });
    });
  });

  it("changes update channel when channel button is clicked", async () => {
    renderWithSettings(true);

    fireEvent.click(screen.getByTestId("channel-beta"));

    await waitFor(() => {
      expect(mockInvoke).toHaveBeenCalledWith("save_app_settings", {
        settingsData: expect.objectContaining({ update_channel: "beta" }),
      });
    });
  });

  it("displays resolved theme", () => {
    renderWithSettings(true);
    expect(screen.getByTestId("theme-resolved")).toBeInTheDocument();
  });

  it("shows version info", () => {
    renderWithSettings(true);
    expect(screen.getByText("ClawHive v0.1.0")).toBeInTheDocument();
  });
});
