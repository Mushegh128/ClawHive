import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { ImportExport } from "./ImportExport";

const mockInvoke = vi.fn();

vi.mock("@tauri-apps/api/core", () => ({
  invoke: (...args: unknown[]) => mockInvoke(...args),
}));

describe("ImportExport", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockInvoke.mockResolvedValue(null);
  });

  it("renders export and import buttons", () => {
    render(<ImportExport />);
    expect(screen.getByTestId("export-btn")).toBeInTheDocument();
    expect(screen.getByTestId("import-btn")).toBeInTheDocument();
  });

  it("calls export_fleet_config when export is clicked", async () => {
    mockInvoke.mockResolvedValue('{"version":1,"devices":[]}');

    // Mock URL APIs and anchor click (jsdom doesn't support blob navigation)
    global.URL.createObjectURL = vi.fn(() => "blob:mock");
    global.URL.revokeObjectURL = vi.fn();
    const mockClick = vi.fn();
    const origCreateElement = document.createElement.bind(document);
    vi.spyOn(document, "createElement").mockImplementation(
      (tag: string, options?: ElementCreationOptions) => {
        const el = origCreateElement(tag, options);
        if (tag === "a") el.click = mockClick;
        return el;
      }
    );

    render(<ImportExport />);
    fireEvent.click(screen.getByTestId("export-btn"));

    await waitFor(() => {
      expect(mockInvoke).toHaveBeenCalledWith("export_fleet_config");
    });

    await waitFor(() => {
      expect(
        screen.getByTestId("import-export-status")
      ).toHaveTextContent("Fleet configuration exported");
    });

    vi.restoreAllMocks();
  });

  it("shows error when export fails", async () => {
    mockInvoke.mockRejectedValue("No devices found");

    render(<ImportExport />);
    fireEvent.click(screen.getByTestId("export-btn"));

    await waitFor(() => {
      expect(screen.getByTestId("import-export-error")).toHaveTextContent(
        "No devices found"
      );
    });
  });

  it("parses imported file and shows preview", async () => {
    const mockConfig = {
      version: 1,
      devices: [
        {
          serial: "DEV001",
          model: "Pixel 4",
          openclaw_port: 18789,
          ssh_port: 8022,
          wifi_ip: "192.168.1.50",
        },
      ],
    };

    mockInvoke.mockResolvedValue(mockConfig);

    render(<ImportExport />);

    // Simulate file selection — FileReader is available in jsdom
    const fileInput = screen.getByTestId("import-file-input");
    const file = new File([JSON.stringify(mockConfig)], "config.json", {
      type: "application/json",
    });
    fireEvent.change(fileInput, { target: { files: [file] } });

    await waitFor(() => {
      expect(mockInvoke).toHaveBeenCalledWith("import_fleet_config", {
        json: expect.any(String),
      });
    });

    await waitFor(() => {
      expect(screen.getByTestId("import-preview")).toBeInTheDocument();
      expect(screen.getByText("Pixel 4")).toBeInTheDocument();
      expect(screen.getByText("DEV001")).toBeInTheDocument();
    });
  });

  it("shows error for invalid import file", async () => {
    mockInvoke.mockRejectedValue("Invalid fleet config: expected value");

    render(<ImportExport />);

    const fileInput = screen.getByTestId("import-file-input");
    const file = new File(["not json"], "bad.json", {
      type: "application/json",
    });
    fireEvent.change(fileInput, { target: { files: [file] } });

    await waitFor(() => {
      expect(screen.getByTestId("import-export-error")).toHaveTextContent(
        "Invalid fleet config"
      );
    });
  });
});
