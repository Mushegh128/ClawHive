import { useEffect, useRef } from "react";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import { WebLinksAddon } from "@xterm/addon-web-links";
import "@xterm/xterm/css/xterm.css";

interface SshConsoleProps {
  /** Whether the session is connected. */
  connected: boolean;
  /** Whether connecting is in progress. */
  connecting: boolean;
  /** Error message from session. */
  error: string | null;
  /** Called when the user types (raw terminal data). */
  onInput: (data: string) => void;
  /** Called when the terminal resizes. */
  onResize: (cols: number, rows: number) => void;
  /** Ref callback to receive incoming data from SSH. */
  onDataRef: React.MutableRefObject<((data: Uint8Array) => void) | null>;
}

export function SshConsole({
  connected,
  connecting,
  error,
  onInput,
  onResize,
  onDataRef,
}: SshConsoleProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const terminalRef = useRef<Terminal | null>(null);
  const fitAddonRef = useRef<FitAddon | null>(null);

  // Initialize terminal
  useEffect(() => {
    if (!containerRef.current) return;

    const terminal = new Terminal({
      cursorBlink: true,
      fontSize: 14,
      fontFamily: "'Cascadia Code', 'Fira Code', 'Consolas', monospace",
      theme: {
        background: "#1a1b26",
        foreground: "#a9b1d6",
        cursor: "#c0caf5",
        selectionBackground: "#33467c",
      },
    });

    const fitAddon = new FitAddon();
    const webLinksAddon = new WebLinksAddon();

    terminal.loadAddon(fitAddon);
    terminal.loadAddon(webLinksAddon);
    terminal.open(containerRef.current);

    // Fit to container
    try {
      fitAddon.fit();
    } catch {
      // Container may not be visible yet
    }

    // Wire up user input
    terminal.onData((data) => {
      onInput(data);
    });

    // Wire up resize
    terminal.onResize(({ cols, rows }) => {
      onResize(cols, rows);
    });

    // Wire up incoming data callback
    onDataRef.current = (data: Uint8Array) => {
      terminal.write(data);
    };

    terminalRef.current = terminal;
    fitAddonRef.current = fitAddon;

    // Handle window resize
    const handleResize = () => {
      try {
        fitAddon.fit();
      } catch {
        // ignore
      }
    };
    window.addEventListener("resize", handleResize);

    return () => {
      window.removeEventListener("resize", handleResize);
      onDataRef.current = null;
      terminal.dispose();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Re-fit when connected state changes
  useEffect(() => {
    if (connected && fitAddonRef.current) {
      try {
        fitAddonRef.current.fit();
      } catch {
        // ignore
      }
    }
  }, [connected]);

  if (error) {
    return (
      <div
        data-testid="ssh-console-error"
        className="flex items-center justify-center h-full bg-gray-900 text-red-400 p-4"
      >
        <p>Connection error: {error}</p>
      </div>
    );
  }

  if (connecting) {
    return (
      <div
        data-testid="ssh-console-connecting"
        className="flex items-center justify-center h-full bg-gray-900 text-gray-400"
      >
        <p>Connecting...</p>
      </div>
    );
  }

  if (!connected) {
    return (
      <div
        data-testid="ssh-console-disconnected"
        className="flex items-center justify-center h-full bg-gray-900 text-gray-500"
      >
        <p>Select a device and click "Open Terminal" to connect.</p>
      </div>
    );
  }

  return (
    <div
      data-testid="ssh-console"
      ref={containerRef}
      className="h-full w-full bg-[#1a1b26]"
    />
  );
}
