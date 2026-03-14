import { useState } from "react";
import { SettingsProvider, useSettings } from "./contexts/SettingsContext";
import { SettingsModal } from "./features/settings/SettingsModal";
import { Onboarding } from "./features/onboarding/Onboarding";
import { UpdateBanner } from "./components/UpdateBanner";
import { FleetDashboard } from "./features/fleet/FleetDashboard";
import { ProPanel } from "./features/pro/ProPanel";
import { Wizard } from "./features/simple/Wizard";

type View = "fleet" | "wizard" | "pro";

function AppContent() {
  const { settings, updateSettings, loading } = useSettings();
  const [view, setView] = useState<View>("fleet");
  const [settingsOpen, setSettingsOpen] = useState(false);

  if (loading) return null;

  if (!settings.first_launch_done) {
    return (
      <Onboarding
        onComplete={(mode) => {
          updateSettings({ first_launch_done: true });
          setView(mode === "pro" ? "pro" : "wizard");
        }}
      />
    );
  }

  return (
    <main className="min-h-screen bg-gray-50 dark:bg-gray-900">
      <UpdateBanner />
      <header className="bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 px-6 py-4 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">
            ClawHive
          </h1>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            Connect your Android phones to get started
          </p>
        </div>
        <nav className="flex gap-2 items-center">
          <button
            data-testid="nav-fleet"
            onClick={() => setView("fleet")}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium ${
              view === "fleet"
                ? "bg-blue-100 dark:bg-blue-900 text-blue-700 dark:text-blue-300"
                : "text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200"
            }`}
          >
            Fleet
          </button>
          <button
            data-testid="nav-wizard"
            onClick={() => setView("wizard")}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium ${
              view === "wizard"
                ? "bg-blue-100 dark:bg-blue-900 text-blue-700 dark:text-blue-300"
                : "text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200"
            }`}
          >
            Setup Wizard
          </button>
          <button
            data-testid="nav-pro"
            onClick={() => setView("pro")}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium ${
              view === "pro"
                ? "bg-blue-100 dark:bg-blue-900 text-blue-700 dark:text-blue-300"
                : "text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200"
            }`}
          >
            Pro
          </button>
          <div className="w-px h-6 bg-gray-200 dark:bg-gray-700 mx-1" />
          <button
            data-testid="settings-btn"
            onClick={() => setSettingsOpen(true)}
            className="p-1.5 rounded-lg text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700"
            title="Settings"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 20 20"
              fill="currentColor"
              className="w-5 h-5"
            >
              <path
                fillRule="evenodd"
                d="M8.34 1.804A1 1 0 019.32 1h1.36a1 1 0 01.98.804l.295 1.473c.497.144.971.342 1.416.587l1.25-.834a1 1 0 011.262.125l.962.962a1 1 0 01.125 1.262l-.834 1.25c.245.445.443.919.587 1.416l1.473.294a1 1 0 01.804.98v1.362a1 1 0 01-.804.98l-1.473.295c-.144.497-.342.971-.587 1.416l.834 1.25a1 1 0 01-.125 1.262l-.962.962a1 1 0 01-1.262.125l-1.25-.834c-.445.245-.919.443-1.416.587l-.294 1.473a1 1 0 01-.98.804H9.32a1 1 0 01-.98-.804l-.295-1.473a5.935 5.935 0 01-1.416-.587l-1.25.834a1 1 0 01-1.262-.125l-.962-.962a1 1 0 01-.125-1.262l.834-1.25a5.935 5.935 0 01-.587-1.416l-1.473-.294A1 1 0 011 11.68V10.32a1 1 0 01.804-.98l1.473-.295c.144-.497.342-.971.587-1.416l-.834-1.25a1 1 0 01.125-1.262l.962-.962A1 1 0 015.38 4.03l1.25.834a5.935 5.935 0 011.416-.587L8.34 1.804zM10 13a3 3 0 100-6 3 3 0 000 6z"
                clipRule="evenodd"
              />
            </svg>
          </button>
        </nav>
      </header>
      <div className={view === "pro" ? "" : "p-6"}>
        {view === "fleet" && <FleetDashboard />}
        {view === "wizard" && <Wizard />}
        {view === "pro" && <ProPanel />}
      </div>
      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
      />
    </main>
  );
}

function App() {
  return (
    <SettingsProvider>
      <AppContent />
    </SettingsProvider>
  );
}

export default App;
