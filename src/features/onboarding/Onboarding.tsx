import { useState } from "react";

interface OnboardingProps {
  onComplete: (mode: "wizard" | "pro") => void;
}

const STEPS = [
  {
    title: "Welcome to ClawHive",
    description:
      "Turn your old Android phones into a powerful AI server cluster. ClawHive connects to your phones via USB, installs everything automatically, and lets you manage your fleet from one screen.",
  },
  {
    title: "What You'll Need",
    description:
      "An Android phone (7.0+, ARM64, 2 GB RAM), a USB cable, and USB debugging enabled. Don't worry — the setup wizard will guide you through enabling ADB step by step.",
  },
  {
    title: "Choose Your Mode",
    description:
      "Simple mode walks you through setup in 3 easy steps. Pro mode gives you full fleet control, SSH console, and config editing. You can switch between modes anytime.",
  },
];

export function Onboarding({ onComplete }: OnboardingProps) {
  const [step, setStep] = useState(0);

  const isLast = step === STEPS.length - 1;
  const current = STEPS[step];

  return (
    <div
      data-testid="onboarding"
      className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900 p-6"
    >
      <div className="max-w-lg w-full bg-white dark:bg-gray-800 rounded-2xl shadow-lg p-8">
        {/* Step indicator */}
        <div data-testid="onboarding-steps" className="flex gap-2 mb-6">
          {STEPS.map((_, i) => (
            <div
              key={i}
              className={`h-1.5 flex-1 rounded-full ${
                i <= step
                  ? "bg-blue-600"
                  : "bg-gray-200 dark:bg-gray-700"
              }`}
            />
          ))}
        </div>

        {/* Content */}
        <h1
          data-testid="onboarding-title"
          className="text-2xl font-bold text-gray-900 dark:text-gray-100 mb-3"
        >
          {current.title}
        </h1>
        <p
          data-testid="onboarding-description"
          className="text-gray-600 dark:text-gray-300 mb-8 leading-relaxed"
        >
          {current.description}
        </p>

        {/* Actions */}
        {!isLast ? (
          <div className="flex justify-between">
            <button
              data-testid="onboarding-skip"
              onClick={() => onComplete("wizard")}
              className="text-sm text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
            >
              Skip
            </button>
            <button
              data-testid="onboarding-next"
              onClick={() => setStep((s) => s + 1)}
              className="px-6 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700"
            >
              Next
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <button
              data-testid="onboarding-simple"
              onClick={() => onComplete("wizard")}
              className="w-full py-2.5 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700"
            >
              Simple Mode — Setup Wizard
            </button>
            <button
              data-testid="onboarding-pro"
              onClick={() => onComplete("pro")}
              className="w-full py-2.5 bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-200 text-sm font-medium rounded-lg hover:bg-gray-300 dark:hover:bg-gray-600"
            >
              Pro Mode — Full Control
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
