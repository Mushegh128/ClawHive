import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import { Onboarding } from "./Onboarding";

describe("Onboarding", () => {
  it("renders first step on mount", () => {
    render(<Onboarding onComplete={vi.fn()} />);
    expect(screen.getByTestId("onboarding")).toBeInTheDocument();
    expect(screen.getByTestId("onboarding-title")).toHaveTextContent(
      "Welcome to ClawHive"
    );
  });

  it("shows next and skip buttons on first step", () => {
    render(<Onboarding onComplete={vi.fn()} />);
    expect(screen.getByTestId("onboarding-next")).toBeInTheDocument();
    expect(screen.getByTestId("onboarding-skip")).toBeInTheDocument();
  });

  it("advances to step 2 when Next is clicked", () => {
    render(<Onboarding onComplete={vi.fn()} />);
    fireEvent.click(screen.getByTestId("onboarding-next"));
    expect(screen.getByTestId("onboarding-title")).toHaveTextContent(
      "What You'll Need"
    );
  });

  it("shows mode selection on last step", () => {
    render(<Onboarding onComplete={vi.fn()} />);
    fireEvent.click(screen.getByTestId("onboarding-next"));
    fireEvent.click(screen.getByTestId("onboarding-next"));
    expect(screen.getByTestId("onboarding-simple")).toBeInTheDocument();
    expect(screen.getByTestId("onboarding-pro")).toBeInTheDocument();
  });

  it("calls onComplete with 'wizard' when Simple Mode is chosen", () => {
    const onComplete = vi.fn();
    render(<Onboarding onComplete={onComplete} />);
    fireEvent.click(screen.getByTestId("onboarding-next"));
    fireEvent.click(screen.getByTestId("onboarding-next"));
    fireEvent.click(screen.getByTestId("onboarding-simple"));
    expect(onComplete).toHaveBeenCalledWith("wizard");
  });

  it("calls onComplete with 'pro' when Pro Mode is chosen", () => {
    const onComplete = vi.fn();
    render(<Onboarding onComplete={onComplete} />);
    fireEvent.click(screen.getByTestId("onboarding-next"));
    fireEvent.click(screen.getByTestId("onboarding-next"));
    fireEvent.click(screen.getByTestId("onboarding-pro"));
    expect(onComplete).toHaveBeenCalledWith("pro");
  });

  it("calls onComplete with 'wizard' when Skip is clicked", () => {
    const onComplete = vi.fn();
    render(<Onboarding onComplete={onComplete} />);
    fireEvent.click(screen.getByTestId("onboarding-skip"));
    expect(onComplete).toHaveBeenCalledWith("wizard");
  });

  it("renders step indicator with 3 steps", () => {
    render(<Onboarding onComplete={vi.fn()} />);
    const steps = screen.getByTestId("onboarding-steps");
    expect(steps.children).toHaveLength(3);
  });
});
