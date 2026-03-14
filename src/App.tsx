import { FleetDashboard } from "./features/fleet/FleetDashboard";

function App() {
  return (
    <main className="min-h-screen bg-gray-50">
      <header className="bg-white border-b border-gray-200 px-6 py-4">
        <h1 className="text-2xl font-bold text-gray-900">ClawHive</h1>
        <p className="text-sm text-gray-500">
          Connect your Android phones to get started
        </p>
      </header>
      <div className="p-6">
        <FleetDashboard />
      </div>
    </main>
  );
}

export default App;
