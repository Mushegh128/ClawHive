import { useState } from "react";
import { useSettings, type Theme, type UpdateChannel } from "../../contexts/SettingsContext";
import { AboutModal } from "./AboutModal";

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
}

const THEMES: { value: Theme; label: string }[] = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "system", label: "System" },
];

const CHANNELS: { value: UpdateChannel; label: string }[] = [
  { value: "stable", label: "Stable" },
  { value: "beta", label: "Beta" },
];

export function SettingsModal({ open, onClose }: SettingsModalProps) {
  const { settings, resolvedTheme, updateSettings } = useSettings();
  const [aboutOpen, setAboutOpen] = useState(false);

  if (!open) return null;

  return (
    <div
      data-testid="settings-overlay"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        data-testid="settings-modal"
        className="bg-white dark:bg-gray-800 rounded-xl shadow-xl w-full max-w-md mx-4 p-6"
      >
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
            Settings
          </h2>
          <button
            data-testid="settings-close"
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 text-xl leading-none"
          >
            &times;
          </button>
        </div>

        {/* Theme */}
        <div className="mb-5">
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
            Theme
          </label>
          <div data-testid="theme-selector" className="flex gap-2">
            {THEMES.map((t) => (
              <button
                key={t.value}
                data-testid={`theme-${t.value}`}
                onClick={() => updateSettings({ theme: t.value })}
                className={`px-4 py-1.5 text-sm rounded-lg border ${
                  settings.theme === t.value
                    ? "bg-blue-600 text-white border-blue-600"
                    : "bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-300 border-gray-300 dark:border-gray-600 hover:border-blue-400"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <p
            data-testid="theme-resolved"
            className="mt-1 text-xs text-gray-500 dark:text-gray-400"
          >
            Current: {resolvedTheme}
          </p>
        </div>

        {/* Update channel */}
        <div className="mb-5">
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
            Update Channel
          </label>
          <div data-testid="channel-selector" className="flex gap-2">
            {CHANNELS.map((c) => (
              <button
                key={c.value}
                data-testid={`channel-${c.value}`}
                onClick={() => updateSettings({ update_channel: c.value })}
                className={`px-4 py-1.5 text-sm rounded-lg border ${
                  settings.update_channel === c.value
                    ? "bg-blue-600 text-white border-blue-600"
                    : "bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-300 border-gray-300 dark:border-gray-600 hover:border-blue-400"
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>

        {/* Footer */}
        <div className="pt-4 border-t border-gray-200 dark:border-gray-700 flex items-center justify-between">
          <p className="text-xs text-gray-400 dark:text-gray-500">
            ClawHive v0.1.0
          </p>
          <button
            data-testid="settings-about-btn"
            onClick={() => setAboutOpen(true)}
            className="text-xs text-blue-600 dark:text-blue-400 hover:underline"
          >
            About
          </button>
        </div>
      </div>
      <AboutModal open={aboutOpen} onClose={() => setAboutOpen(false)} />
    </div>
  );
}
