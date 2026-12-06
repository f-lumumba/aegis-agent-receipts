import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { PasteButton } from "./PasteButton";

const original = Object.getOwnPropertyDescriptor(navigator, "clipboard");
afterEach(() => {
  cleanup(); vi.restoreAllMocks();
  if (original) Object.defineProperty(navigator, "clipboard", original);
  else Reflect.deleteProperty(navigator, "clipboard");
});

describe("clipboard access", () => {
  it("hands text to the scanner when clipboard access is allowed", async () => {
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { readText: async () => "Receipt 123" } });
    const onText = vi.fn();
    render(<PasteButton onText={onText} />);
    fireEvent.click(screen.getByRole("button"));
    await waitFor(() => expect(onText).toHaveBeenCalledWith("Receipt 123"));
  });
  it("invokes the manual-paste fallback after a permission denial", async () => {
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { readText: async () => { throw new Error("denied"); } } });
    const onBlocked = vi.fn();
    const onText = vi.fn();
    render(<PasteButton onText={onText} onBlocked={onBlocked} />);
    fireEvent.click(screen.getByRole("button"));
    await waitFor(() => expect(onBlocked).toHaveBeenCalledOnce());
    expect(onText).not.toHaveBeenCalled();
  });
});