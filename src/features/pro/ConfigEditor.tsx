import { useState, useCallback } from "react";
import CodeMirror from "@uiw/react-codemirror";
import { json } from "@codemirror/lang-json";
import { invoke } from "@tauri-apps/api/core";
import type { Device } from "../../lib/types";

interface ConfigEditorProps {
  device: Device | null;
}

export function ConfigEditor({ device }: ConfigEditorProps) {
  const [content, setContent] = useState("");
  const [originalContent, setOriginalContent] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [jsonValid, setJsonValid] = useState(true);

  const handleFetch = useCallback(async () => {
    if (!device) return;
    setLoading(true);
    setError(null);
    setSaved(false);
    try {
      const host = device.wifi_ip ?? "127.0.0.1";
      const result = await invoke<string>("fetch_config", {
        serial: device.serial,
        host,
        port: device.ssh_port,
      });
      setContent(result);
      setOriginalContent(result);
      validateJson(result);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }, [device]);

  const handleSave = useCallback(async () => {
    if (!device || !jsonValid) return;
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      const host = device.wifi_ip ?? "127.0.0.1";
      await invoke("save_config", {
        serial: device.serial,
        host,
        port: device.ssh_port,
        content,
      });
      setOriginalContent(content);
      setSaved(true);
    } catch (e) {
      setError(String(e));
    } finally {
      setSaving(false);
    }
  }, [device, content, jsonValid]);

  const validateJson = (value: string) => {
    try {
      JSON.parse(value);
      setJsonValid(true);
    } catch {
      setJsonValid(value.trim() === "");
    }
  };

  const handleChange = useCallback((value: string) => {
    setContent(value);
    setSaved(false);
    validateJson(value);
  }, []);

  const hasChanges = content !== originalContent;

  if (!device) {
    return (
      <div
        data-testid="config-no-device"
        className="flex items-center justify-center h-full text-gray-400 text-sm"
      >
        Select a device to edit its configuration
      </div>
    );
  }

  return (
    <div data-testid="config-editor" className="flex flex-col h-full">
      {/* Toolbar */}
      <div className="flex items-center gap-3 px-4 py-2 bg-gray-50 border-b border-gray-200">
        <button
          data-testid="config-fetch"
          onClick={handleFetch}
          disabled={loading}
          className="px-3 py-1 bg-blue-600 text-white text-sm rounded disabled:opacity-50 hover:bg-blue-700"
        >
          {loading ? "Loading..." : "Fetch Config"}
        </button>
        <button
          data-testid="config-save"
          onClick={handleSave}
          disabled={saving || !jsonValid || !hasChanges}
          className="px-3 py-1 bg-green-600 text-white text-sm rounded disabled:opacity-50 hover:bg-green-700"
        >
          {saving ? "Saving..." : "Save"}
        </button>

        {!jsonValid && content.trim() !== "" && (
          <span
            data-testid="config-invalid-json"
            className="text-xs text-red-600 font-medium"
          >
            Invalid JSON
          </span>
        )}

        {jsonValid && hasChanges && (
          <span
            data-testid="config-unsaved"
            className="text-xs text-yellow-600 font-medium"
          >
            Unsaved changes
          </span>
        )}

        {saved && (
          <span
            data-testid="config-saved"
            className="text-xs text-green-600 font-medium"
          >
            Saved
          </span>
        )}
      </div>

      {/* Error */}
      {error && (
        <div
          data-testid="config-error"
          className="px-4 py-2 bg-red-50 text-red-700 text-sm border-b border-red-200"
        >
          {error}
        </div>
      )}

      {/* Editor */}
      <div data-testid="config-editor-area" className="flex-1 min-h-0 overflow-auto">
        <CodeMirror
          value={content}
          onChange={handleChange}
          extensions={[json()]}
          theme="dark"
          height="100%"
          basicSetup={{
            lineNumbers: true,
            foldGutter: true,
            bracketMatching: true,
            closeBrackets: true,
            autocompletion: true,
          }}
        />
      </div>
    </div>
  );
}
