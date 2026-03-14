import { useCallback, useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import type { SshSessionInfo } from "../lib/types";

/** State of an SSH terminal session. */
export interface SshSessionState {
  /** Session ID from the backend. */
  sessionId: string | null;
  /** Whether the session is currently connecting. */
  connecting: boolean;
  /** Whether the session is connected and active. */
  connected: boolean;
  /** Error message if connection failed. */
  error: string | null;
  /** Open a new terminal session. */
  open: (serial: string, host: string, port?: number) => Promise<void>;
  /** Write data to the terminal. */
  write: (data: string) => Promise<void>;
  /** Resize the terminal. */
  resize: (cols: number, rows: number) => Promise<void>;
  /** Close the session. */
  close: () => Promise<void>;
  /** Callback for incoming data — set this to pipe data to xterm. */
  onData: React.MutableRefObject<((data: Uint8Array) => void) | null>;
}

/** Hook for managing an SSH terminal session lifecycle. */
export function useSshSession(): SshSessionState {
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const onData = useRef<((data: Uint8Array) => void) | null>(null);
  const unlistenRef = useRef<(() => void) | null>(null);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (unlistenRef.current) {
        unlistenRef.current();
      }
    };
  }, []);

  const open = useCallback(
    async (serial: string, host: string, port?: number) => {
      setConnecting(true);
      setError(null);

      try {
        const info = await invoke<SshSessionInfo>("ssh_open", {
          serial,
          host,
          port: port ?? 8022,
        });

        setSessionId(info.session_id);
        setConnected(true);

        // Listen for SSH output events
        const unlisten = await listen<number[]>(info.event_name, (event) => {
          const bytes = new Uint8Array(event.payload);
          if (bytes.length === 0) {
            // EOF — session closed
            setConnected(false);
            return;
          }
          if (onData.current) {
            onData.current(bytes);
          }
        });

        unlistenRef.current = unlisten;
      } catch (e) {
        setError(String(e));
        setConnected(false);
      } finally {
        setConnecting(false);
      }
    },
    []
  );

  const write = useCallback(
    async (data: string) => {
      if (!sessionId) return;
      const encoder = new TextEncoder();
      const bytes = Array.from(encoder.encode(data));
      await invoke("ssh_write", { sessionId, data: bytes });
    },
    [sessionId]
  );

  const resize = useCallback(
    async (cols: number, rows: number) => {
      if (!sessionId) return;
      await invoke("ssh_resize", { sessionId, cols, rows });
    },
    [sessionId]
  );

  const close = useCallback(async () => {
    if (sessionId) {
      await invoke("ssh_close", { sessionId });
    }
    if (unlistenRef.current) {
      unlistenRef.current();
      unlistenRef.current = null;
    }
    setSessionId(null);
    setConnected(false);
  }, [sessionId]);

  return {
    sessionId,
    connecting,
    connected,
    error,
    open,
    write,
    resize,
    close,
    onData,
  };
}
