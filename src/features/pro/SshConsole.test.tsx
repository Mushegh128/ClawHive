import { render, screen } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import { SshConsole } from "./SshConsole";

// Mock xterm.js — it requires a DOM and canvas, which jsdom doesn't fully support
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

describe("SshConsole", () => {
  const defaultProps = {
    connected: false,
    connecting: false,
    error: null,
    onInput: vi.fn(),
    onResize: vi.fn(),
    onDataRef: { current: null },
  };

  it("shows disconnected message when not connected", () => {
    render(<SshConsole {...defaultProps} />);
    expect(screen.getByTestId("ssh-console-disconnected")).toBeInTheDocument();
    expect(screen.getByText(/Select a device/)).toBeInTheDocument();
  });

  it("shows connecting message while connecting", () => {
    render(<SshConsole {...defaultProps} connecting={true} />);
    expect(screen.getByTestId("ssh-console-connecting")).toBeInTheDocument();
    expect(screen.getByText("Connecting...")).toBeInTheDocument();
  });

  it("shows error message when there is an error", () => {
    render(
      <SshConsole {...defaultProps} error="Connection refused" />
    );
    expect(screen.getByTestId("ssh-console-error")).toBeInTheDocument();
    expect(screen.getByText(/Connection refused/)).toBeInTheDocument();
  });

  it("renders terminal container when connected", () => {
    render(<SshConsole {...defaultProps} connected={true} />);
    expect(screen.getByTestId("ssh-console")).toBeInTheDocument();
  });

  it("error takes priority over connecting state", () => {
    render(
      <SshConsole
        {...defaultProps}
        connecting={true}
        error="Auth failed"
      />
    );
    expect(screen.getByTestId("ssh-console-error")).toBeInTheDocument();
  });
});
