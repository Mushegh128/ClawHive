import { useState, useEffect } from "react";

export interface UpdateInfo {
  currentVersion: string;
  latestVersion: string;
  downloadUrl: string;
  hasUpdate: boolean;
}

const CURRENT_VERSION = "0.1.0";
const GITHUB_RELEASES_URL =
  "https://api.github.com/repos/Mushegh/ClawHive/releases/latest";

/**
 * Check GitHub Releases for a newer version of ClawHive.
 * Returns update info if available, null while loading.
 */
export function useUpdater() {
  const [update, setUpdate] = useState<UpdateInfo | null>(null);
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function check() {
      try {
        const res = await fetch(GITHUB_RELEASES_URL);
        if (!res.ok) {
          setChecking(false);
          return;
        }
        const data = await res.json();
        const latestTag: string = data.tag_name ?? "";
        const latestVersion = latestTag.replace(/^v/, "");
        const downloadUrl: string = data.html_url ?? "";

        if (!cancelled) {
          setUpdate({
            currentVersion: CURRENT_VERSION,
            latestVersion,
            downloadUrl,
            hasUpdate: latestVersion !== "" && latestVersion !== CURRENT_VERSION,
          });
        }
      } catch (e) {
        if (!cancelled) setError(String(e));
      } finally {
        if (!cancelled) setChecking(false);
      }
    }

    check();
    return () => {
      cancelled = true;
    };
  }, []);

  return { update, checking, error };
}
