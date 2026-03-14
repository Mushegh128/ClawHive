import { render, screen, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { UpdateBanner } from "./UpdateBanner";

describe("UpdateBanner", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("renders nothing while checking", () => {
    // Fetch that never resolves
    global.fetch = vi.fn(
      () => new Promise<Response>(() => {})
    ) as typeof fetch;
    render(<UpdateBanner />);
    expect(screen.queryByTestId("update-banner")).not.toBeInTheDocument();
  });

  it("renders nothing when no update available", async () => {
    global.fetch = vi.fn(() =>
      Promise.resolve({
        ok: true,
        json: () =>
          Promise.resolve({
            tag_name: "v0.1.0",
            html_url: "https://github.com/Mushegh/ClawHive/releases/v0.1.0",
          }),
      })
    ) as unknown as typeof fetch;

    render(<UpdateBanner />);
    // Wait for the check to complete
    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalled();
    });
    expect(screen.queryByTestId("update-banner")).not.toBeInTheDocument();
  });

  it("renders banner when update is available", async () => {
    global.fetch = vi.fn(() =>
      Promise.resolve({
        ok: true,
        json: () =>
          Promise.resolve({
            tag_name: "v0.2.0",
            html_url: "https://github.com/Mushegh/ClawHive/releases/v0.2.0",
          }),
      })
    ) as unknown as typeof fetch;

    render(<UpdateBanner />);
    await waitFor(() => {
      expect(screen.getByTestId("update-banner")).toBeInTheDocument();
    });
    expect(screen.getByText(/v0\.2\.0 is available/)).toBeInTheDocument();
    expect(screen.getByTestId("update-download-link")).toHaveAttribute(
      "href",
      "https://github.com/Mushegh/ClawHive/releases/v0.2.0"
    );
  });

  it("renders nothing when fetch fails", async () => {
    global.fetch = vi.fn(() =>
      Promise.resolve({ ok: false })
    ) as unknown as typeof fetch;

    render(<UpdateBanner />);
    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalled();
    });
    expect(screen.queryByTestId("update-banner")).not.toBeInTheDocument();
  });
});
