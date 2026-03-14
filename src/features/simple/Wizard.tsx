import { useState, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { useDevices } from "../../hooks/useDevices";
import type { InstallProgress } from "../../lib/install-types";

type WizardStep = "connect" | "apikey" | "installing" | "done";

export function Wizard() {
  const [step, setStep] = useState<WizardStep>("connect");
  const [apiKey, setApiKey] = useState("");
  const [progress, setProgress] = useState<InstallProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { devices } = useDevices();

  // Auto-advance from "connect" to "apikey" when a device is detected
  const readyDevice = devices.find(
    (d) => d.state.type === "AdbEnabled" || d.state.type === "Connected"
  );

  useEffect(() => {
    if (step === "connect" && readyDevice) {
      setStep("apikey");
    }
  }, [step, readyDevice]);

  // Listen for install progress events
  useEffect(() => {
    const unlisten = listen<InstallProgress>("install-progress", (event) => {
      setProgress(event.payload);
      if (event.payload.error) {
        setError(event.payload.error);
      }
      if (event.payload.done) {
        setStep("done");
      }
    });
    return () => {
      unlisten.then((fn) => fn());
    };
  }, []);

  const handleStartInstall = async () => {
    if (!readyDevice || !apiKey.trim()) return;
    setStep("installing");
    setError(null);
    try {
      await invoke("start_install", {
        serial: readyDevice.serial,
        apiKey: apiKey.trim(),
      });
    } catch (err) {
      setError(String(err));
    }
  };

  const handleRetry = () => {
    setError(null);
    setStep("apikey");
    setProgress(null);
  };

  return (
    <div
      data-testid="wizard"
      className="max-w-lg mx-auto bg-white rounded-xl shadow-lg p-8"
    >
      {step === "connect" && <StepConnect />}
      {step === "apikey" && (
        <StepApiKey
          apiKey={apiKey}
          onApiKeyChange={setApiKey}
          onSubmit={handleStartInstall}
          deviceName={readyDevice?.model || readyDevice?.serial || ""}
        />
      )}
      {step === "installing" && (
        <StepInstalling progress={progress} error={error} onRetry={handleRetry} />
      )}
      {step === "done" && <StepDone />}
    </div>
  );
}

function StepConnect() {
  return (
    <div data-testid="wizard-step-connect">
      <h2 className="text-xl font-bold text-gray-900 mb-4">
        Connect your phone
      </h2>
      <ol className="list-decimal list-inside space-y-3 text-gray-600">
        <li>
          On your phone, go to <strong>Settings &gt; About phone</strong>
        </li>
        <li>
          Tap <strong>Build number</strong> 7 times to enable Developer options
        </li>
        <li>
          Go to <strong>Settings &gt; Developer options</strong>
        </li>
        <li>
          Enable <strong>USB debugging</strong>
        </li>
        <li>Connect your phone via USB cable</li>
        <li>
          Tap <strong>Allow</strong> on the USB debugging prompt
        </li>
      </ol>
      <div className="mt-6 text-center">
        <div className="inline-block animate-pulse text-blue-500">
          Waiting for device...
        </div>
      </div>
    </div>
  );
}

interface StepApiKeyProps {
  apiKey: string;
  onApiKeyChange: (key: string) => void;
  onSubmit: () => void;
  deviceName: string;
}

function StepApiKey({ apiKey, onApiKeyChange, onSubmit, deviceName }: StepApiKeyProps) {
  return (
    <div data-testid="wizard-step-apikey">
      <h2 className="text-xl font-bold text-gray-900 mb-2">
        Enter your AI API key
      </h2>
      {deviceName && (
        <p className="text-sm text-green-600 mb-4">
          Device detected: <strong>{deviceName}</strong>
        </p>
      )}
      <p className="text-gray-500 text-sm mb-4">
        Your API key is used to authenticate the OpenClaw agent on your phone.
      </p>
      <input
        data-testid="apikey-input"
        type="password"
        value={apiKey}
        onChange={(e) => onApiKeyChange(e.target.value)}
        placeholder="sk-..."
        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
      />
      <button
        data-testid="install-button"
        onClick={onSubmit}
        disabled={!apiKey.trim()}
        className="mt-4 w-full py-2 px-4 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 disabled:bg-gray-300 disabled:cursor-not-allowed"
      >
        Start Installation
      </button>
    </div>
  );
}

interface StepInstallingProps {
  progress: InstallProgress | null;
  error: string | null;
  onRetry: () => void;
}

function StepInstalling({ progress, error, onRetry }: StepInstallingProps) {
  return (
    <div data-testid="wizard-step-installing">
      <h2 className="text-xl font-bold text-gray-900 mb-4">
        Installing OpenClaw...
      </h2>

      {/* Progress bar */}
      <div className="w-full bg-gray-200 rounded-full h-3 mb-2">
        <div
          data-testid="progress-bar"
          className="bg-blue-600 h-3 rounded-full transition-all duration-300"
          style={{ width: `${progress?.percent ?? 0}%` }}
        />
      </div>
      <p className="text-sm text-gray-500 mb-4">
        {progress?.label ?? "Starting..."}
        {progress ? ` (${progress.percent}%)` : ""}
      </p>

      {/* Log output */}
      {progress?.log && (
        <pre
          data-testid="install-log"
          className="bg-gray-900 text-green-400 text-xs p-3 rounded-lg max-h-48 overflow-y-auto font-mono"
        >
          {progress.log}
        </pre>
      )}

      {/* Error */}
      {error && (
        <div data-testid="install-error" className="mt-4">
          <p className="text-red-600 text-sm font-medium">{error}</p>
          <button
            data-testid="retry-button"
            onClick={onRetry}
            className="mt-2 px-4 py-2 bg-red-600 text-white rounded-lg text-sm hover:bg-red-700"
          >
            Retry
          </button>
        </div>
      )}
    </div>
  );
}

function StepDone() {
  return (
    <div data-testid="wizard-step-done" className="text-center">
      <div className="text-5xl mb-4">&#10003;</div>
      <h2 className="text-xl font-bold text-green-700 mb-2">
        Installation Complete!
      </h2>
      <p className="text-gray-500">
        OpenClaw is running on your phone. You can now close this wizard and
        manage your device from the fleet dashboard.
      </p>
    </div>
  );
}
