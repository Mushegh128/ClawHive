import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  type ReactNode,
} from "react";
import { invoke } from "@tauri-apps/api/core";

export type Theme = "light" | "dark" | "system";
export type UpdateChannel = "stable" | "beta";

export interface AppSettings {
  theme: Theme;
  update_channel: UpdateChannel;
  first_launch_done: boolean;
}

const defaultSettings: AppSettings = {
  theme: "system",
  update_channel: "stable",
  first_launch_done: false,
};

interface SettingsContextValue {
  settings: AppSettings;
  /** The resolved theme (never "system" — always "light" or "dark"). */
  resolvedTheme: "light" | "dark";
  updateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  loading: boolean;
}

const SettingsContext = createContext<SettingsContextValue>({
  settings: defaultSettings,
  resolvedTheme: "light",
  updateSettings: async () => {},
  loading: true,
});

/** Resolve "system" theme to actual light/dark based on OS preference. */
function resolveSystemTheme(): "light" | "dark" {
  if (typeof window === "undefined") return "light";
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<AppSettings>(defaultSettings);
  const [loading, setLoading] = useState(true);
  const [systemTheme, setSystemTheme] = useState<"light" | "dark">(
    resolveSystemTheme
  );

  // Load settings from Rust backend on mount
  useEffect(() => {
    invoke<AppSettings>("get_settings")
      .then((s) => setSettings(s))
      .catch(() => {
        // Use defaults if backend unavailable
      })
      .finally(() => setLoading(false));
  }, []);

  // Listen for OS theme changes
  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const handler = (e: MediaQueryListEvent) => {
      setSystemTheme(e.matches ? "dark" : "light");
    };
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);

  const resolvedTheme: "light" | "dark" =
    settings.theme === "system" ? systemTheme : settings.theme;

  // Apply dark class to <html>
  useEffect(() => {
    const html = document.documentElement;
    if (resolvedTheme === "dark") {
      html.classList.add("dark");
    } else {
      html.classList.remove("dark");
    }
  }, [resolvedTheme]);

  const updateSettings = useCallback(
    async (patch: Partial<AppSettings>) => {
      const updated = { ...settings, ...patch };
      setSettings(updated);
      try {
        await invoke("save_app_settings", { settingsData: updated });
      } catch {
        // Silently fail — settings will still be in-memory
      }
    },
    [settings]
  );

  return (
    <SettingsContext.Provider
      value={{ settings, resolvedTheme, updateSettings, loading }}
    >
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings() {
  return useContext(SettingsContext);
}
