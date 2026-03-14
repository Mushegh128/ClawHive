import { useUpdater } from "../hooks/useUpdater";

export function UpdateBanner() {
  const { update, checking } = useUpdater();

  if (checking || !update?.hasUpdate) return null;

  return (
    <div
      data-testid="update-banner"
      className="flex items-center justify-between px-4 py-2 bg-blue-600 text-white text-sm"
    >
      <span>
        ClawHive v{update.latestVersion} is available (current: v
        {update.currentVersion})
      </span>
      <a
        data-testid="update-download-link"
        href={update.downloadUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="px-3 py-1 bg-white text-blue-600 font-medium rounded hover:bg-blue-50"
      >
        Download
      </a>
    </div>
  );
}
