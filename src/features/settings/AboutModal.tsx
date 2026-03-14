interface AboutModalProps {
  open: boolean;
  onClose: () => void;
}

export function AboutModal({ open, onClose }: AboutModalProps) {
  if (!open) return null;

  return (
    <div
      data-testid="about-overlay"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        data-testid="about-modal"
        className="bg-white dark:bg-gray-800 rounded-xl shadow-xl w-full max-w-sm mx-4 p-6 text-center"
      >
        <h2 className="text-xl font-bold text-gray-900 dark:text-gray-100 mb-1">
          ClawHive
        </h2>
        <p
          data-testid="about-version"
          className="text-sm text-gray-500 dark:text-gray-400 mb-4"
        >
          Version 0.1.0
        </p>
        <p className="text-sm text-gray-600 dark:text-gray-300 mb-6">
          Turn old Android phones into an AI server cluster.
        </p>

        <div className="flex flex-col gap-2 mb-6 text-sm">
          <a
            data-testid="about-github"
            href="https://github.com/Mushegh/ClawHive"
            target="_blank"
            rel="noopener noreferrer"
            className="text-blue-600 dark:text-blue-400 hover:underline"
          >
            GitHub Repository
          </a>
          <a
            data-testid="about-license"
            href="https://github.com/Mushegh/ClawHive/blob/master/LICENSE"
            target="_blank"
            rel="noopener noreferrer"
            className="text-blue-600 dark:text-blue-400 hover:underline"
          >
            MIT License
          </a>
          <a
            data-testid="about-privacy"
            href="https://github.com/Mushegh/ClawHive/blob/master/PRIVACY.md"
            target="_blank"
            rel="noopener noreferrer"
            className="text-blue-600 dark:text-blue-400 hover:underline"
          >
            Privacy Policy
          </a>
        </div>

        <button
          data-testid="about-close"
          onClick={onClose}
          className="px-6 py-2 bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-200 text-sm rounded-lg hover:bg-gray-300 dark:hover:bg-gray-600"
        >
          Close
        </button>
      </div>
    </div>
  );
}
