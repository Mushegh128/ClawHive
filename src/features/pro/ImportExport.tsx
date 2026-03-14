import { useState, useCallback, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";

interface FleetConfig {
  version: number;
  devices: {
    serial: string;
    model: string;
    openclaw_port: number;
    ssh_port: number;
    wifi_ip: string | null;
  }[];
}

export function ImportExport() {
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [importPreview, setImportPreview] = useState<FleetConfig | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleExport = useCallback(async () => {
    setError(null);
    setStatus(null);
    try {
      const json = await invoke<string>("export_fleet_config");

      // Create a downloadable blob
      const blob = new Blob([json], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "clawhive-fleet-config.json";
      a.click();
      URL.revokeObjectURL(url);

      setStatus("Fleet configuration exported");
    } catch (e) {
      setError(String(e));
    }
  }, []);

  const handleImportClick = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const handleFileSelected = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;

      setError(null);
      setStatus(null);
      setImportPreview(null);

      try {
        const text = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as string);
          reader.onerror = () => reject(reader.error);
          reader.readAsText(file);
        });
        const config = await invoke<FleetConfig>("import_fleet_config", {
          json: text,
        });
        setImportPreview(config);
        setStatus(
          `Parsed ${config.devices.length} device(s) from config (v${config.version})`
        );
      } catch (e) {
        setError(String(e));
      }

      // Reset file input so same file can be re-selected
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    },
    []
  );

  return (
    <div data-testid="import-export" className="flex flex-col gap-4 p-4">
      <h3 className="text-sm font-semibold text-gray-700">
        Fleet Configuration
      </h3>

      <div className="flex gap-3">
        <button
          data-testid="export-btn"
          onClick={handleExport}
          className="px-4 py-2 bg-blue-600 text-white text-sm rounded hover:bg-blue-700"
        >
          Export Config
        </button>

        <button
          data-testid="import-btn"
          onClick={handleImportClick}
          className="px-4 py-2 bg-gray-600 text-white text-sm rounded hover:bg-gray-700"
        >
          Import Config
        </button>

        <input
          ref={fileInputRef}
          data-testid="import-file-input"
          type="file"
          accept=".json"
          onChange={handleFileSelected}
          className="hidden"
        />
      </div>

      {status && (
        <div
          data-testid="import-export-status"
          className="text-sm text-green-600"
        >
          {status}
        </div>
      )}

      {error && (
        <div
          data-testid="import-export-error"
          className="text-sm text-red-600"
        >
          {error}
        </div>
      )}

      {importPreview && (
        <div data-testid="import-preview" className="mt-2">
          <h4 className="text-xs font-medium text-gray-500 mb-2">
            Imported Devices
          </h4>
          <table className="w-full text-sm border border-gray-200 rounded">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-3 py-1 text-left text-gray-600">Serial</th>
                <th className="px-3 py-1 text-left text-gray-600">Model</th>
                <th className="px-3 py-1 text-left text-gray-600">
                  SSH Port
                </th>
                <th className="px-3 py-1 text-left text-gray-600">WiFi IP</th>
              </tr>
            </thead>
            <tbody>
              {importPreview.devices.map((d) => (
                <tr key={d.serial} className="border-t border-gray-100">
                  <td className="px-3 py-1">{d.serial}</td>
                  <td className="px-3 py-1">{d.model}</td>
                  <td className="px-3 py-1">{d.ssh_port}</td>
                  <td className="px-3 py-1">{d.wifi_ip ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
