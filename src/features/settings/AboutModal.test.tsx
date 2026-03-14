import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import { AboutModal } from "./AboutModal";

describe("AboutModal", () => {
  it("renders nothing when closed", () => {
    render(<AboutModal open={false} onClose={vi.fn()} />);
    expect(screen.queryByTestId("about-modal")).not.toBeInTheDocument();
  });

  it("renders modal when open", () => {
    render(<AboutModal open={true} onClose={vi.fn()} />);
    expect(screen.getByTestId("about-modal")).toBeInTheDocument();
    expect(screen.getByText("ClawHive")).toBeInTheDocument();
  });

  it("shows version info", () => {
    render(<AboutModal open={true} onClose={vi.fn()} />);
    expect(screen.getByTestId("about-version")).toHaveTextContent("0.1.0");
  });

  it("shows GitHub, license, and privacy links", () => {
    render(<AboutModal open={true} onClose={vi.fn()} />);
    expect(screen.getByTestId("about-github")).toHaveAttribute(
      "href",
      "https://github.com/Mushegh/ClawHive"
    );
    expect(screen.getByTestId("about-license")).toBeInTheDocument();
    expect(screen.getByTestId("about-privacy")).toBeInTheDocument();
  });

  it("calls onClose when close button is clicked", () => {
    const onClose = vi.fn();
    render(<AboutModal open={true} onClose={onClose} />);
    fireEvent.click(screen.getByTestId("about-close"));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("calls onClose when clicking overlay backdrop", () => {
    const onClose = vi.fn();
    render(<AboutModal open={true} onClose={onClose} />);
    fireEvent.click(screen.getByTestId("about-overlay"));
    expect(onClose).toHaveBeenCalledOnce();
  });
});
