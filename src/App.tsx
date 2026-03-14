import { useState } from "react";
import { FleetDashboard } from "./features/fleet/FleetDashboard";
import { ProPanel } from "./features/pro/ProPanel";
import { Wizard } from "./features/simple/Wizard";

type View = "fleet" | "wizard" | "pro";

function App() {
  const [view, setView] = useState<View>("fleet");

  return (
    <main className="min-h-screen bg-gray-50">
      <header className="bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">ClawHive</h1>
          <p className="text-sm text-gray-500">
            Connect your Android phones to get started
          </p>
        </div>
        <nav className="flex gap-2">
          <button
            data-testid="nav-fleet"
            onClick={() => setView("fleet")}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium ${
              view === "fleet"
                ? "bg-blue-100 text-blue-700"
                : "text-gray-500 hover:text-gray-700"
            }`}
          >
            Fleet
          </button>
          <button
            data-testid="nav-wizard"
            onClick={() => setView("wizard")}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium ${
              view === "wizard"
                ? "bg-blue-100 text-blue-700"
                : "text-gray-500 hover:text-gray-700"
            }`}
          >
            Setup Wizard
          </button>
          <button
            data-testid="nav-pro"
            onClick={() => setView("pro")}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium ${
              view === "pro"
                ? "bg-blue-100 text-blue-700"
                : "text-gray-500 hover:text-gray-700"
            }`}
          >
            Pro
          </button>
        </nav>
      </header>
      <div className={view === "pro" ? "" : "p-6"}>
        {view === "fleet" && <FleetDashboard />}
        {view === "wizard" && <Wizard />}
        {view === "pro" && <ProPanel />}
      </div>
    </main>
  );
}

export default App;
