import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import App from "./App";

// Mock Tauri APIs
const mockInvoke = vi.fn();
vi.mock("@tauri-apps/api/core", () => ({
  invoke: (...args: unknown[]) => mockInvoke(...args),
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

// Mock CodeMirror for Config Editor
vi.mock("@uiw/react-codemirror", () => ({
  default: (props: { value?: string; onChange?: (v: string) => void }) => (
    <textarea
      data-testid="codemirror-mock"
      value={props.value}
      onChange={(e) => props.onChange?.(e.target.value)}
    />
  ),
}));

vi.mock("@codemirror/lang-json", () => ({
  json: vi.fn(() => []),
}));

/** Helper: mock settings with first_launch_done = true (main UI shown). */
function mockSettingsDone() {
  mockInvoke.mockImplementation((cmd: string) => {
    if (cmd === "get_settings") {
      return Promise.resolve({
        theme: "system",
        update_channel: "stable",
        first_launch_done: true,
      });
    }
    return Promise.resolve([]);
  });
}

/** Helper: mock settings with first_launch_done = false (onboarding shown). */
function mockSettingsFirstLaunch() {
  mockInvoke.mockImplementation((cmd: string) => {
    if (cmd === "get_settings") {
      return Promise.resolve({
        theme: "system",
        update_channel: "stable",
        first_launch_done: false,
      });
    }
    return Promise.resolve([]);
  });
}

// Suppress UpdateBanner fetch in App tests
const originalFetch = global.fetch;
beforeEach(() => {
  global.fetch = vi.fn(() => Promise.resolve({ ok: false })) as unknown as typeof fetch;
});
afterEach(() => {
  global.fetch = originalFetch;
});

describe("App — main UI (first_launch_done: true)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    global.fetch = vi.fn(() => Promise.resolve({ ok: false })) as unknown as typeof fetch;
    mockSettingsDone();
  });

  it("renders the app title", async () => {
    render(<App />);
    await waitFor(() => {
      expect(screen.getByText("ClawHive")).toBeInTheDocument();
    });
  });

  it("renders the subtitle", async () => {
    render(<App />);
    await waitFor(() => {
      expect(
        screen.getByText("Connect your Android phones to get started")
      ).toBeInTheDocument();
    });
  });

  it("shows fleet view by default", async () => {
    render(<App />);
    await waitFor(() => {
      expect(screen.getByTestId("nav-fleet")).toBeInTheDocument();
    });
    expect(screen.getByTestId("nav-wizard")).toBeInTheDocument();
    expect(screen.getByTestId("nav-pro")).toBeInTheDocument();
  });

  it("switches to wizard view when clicking Setup Wizard", async () => {
    render(<App />);
    await waitFor(() => {
      expect(screen.getByTestId("nav-wizard")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId("nav-wizard"));
    expect(screen.getByTestId("wizard")).toBeInTheDocument();
  });

  it("switches to pro view when clicking Pro", async () => {
    render(<App />);
    await waitFor(() => {
      expect(screen.getByTestId("nav-pro")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId("nav-pro"));
    expect(screen.getByTestId("pro-panel")).toBeInTheDocument();
  });

  it("shows settings button", async () => {
    render(<App />);
    await waitFor(() => {
      expect(screen.getByTestId("settings-btn")).toBeInTheDocument();
    });
  });

  it("opens settings modal when settings button is clicked", async () => {
    render(<App />);
    await waitFor(() => {
      expect(screen.getByTestId("settings-btn")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId("settings-btn"));
    expect(screen.getByTestId("settings-modal")).toBeInTheDocument();
  });
});

describe("App — onboarding (first_launch_done: false)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSettingsFirstLaunch();
  });

  it("shows onboarding when first_launch_done is false", async () => {
    render(<App />);
    await waitFor(() => {
      expect(screen.getByTestId("onboarding")).toBeInTheDocument();
    });
  });

  it("transitions to main UI after completing onboarding", async () => {
    render(<App />);
    await waitFor(() => {
      expect(screen.getByTestId("onboarding")).toBeInTheDocument();
    });

    // Navigate through onboarding steps
    fireEvent.click(screen.getByTestId("onboarding-next"));
    fireEvent.click(screen.getByTestId("onboarding-next"));
    fireEvent.click(screen.getByTestId("onboarding-simple"));

    await waitFor(() => {
      expect(screen.queryByTestId("onboarding")).not.toBeInTheDocument();
    });
  });
});
