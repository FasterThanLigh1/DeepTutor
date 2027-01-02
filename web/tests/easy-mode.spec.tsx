import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { EasyModeProvider, useEasyMode } from "@/features/easy-mode/EasyModeContext";
import type { EasyModePreference } from "@/lib/easy-mode";

const api = vi.hoisted(() => ({ fetchEasyMode: vi.fn(), saveEasyMode: vi.fn() }));
vi.mock("@/features/easy-mode/api", () => api);
vi.mock("@/lib/recovery-principal", () => ({
  RECOVERY_PRINCIPAL_CHANGED: "principal-changed",
  recoveryPrincipal: () => "learner",
}));

const EASY: EasyModePreference = { enabled: true, text_size: "large", intro: "done" };

function Controls() {
  const { preference, update } = useEasyMode();
  return (
    <button type="button" onClick={() => void update({ enabled: false })}>
      {preference.enabled ? "easy" : "full"} {preference.text_size}
    </button>
  );
}

const showControls = () =>
  render(
    <EasyModeProvider>
      <Controls />
    </EasyModeProvider>,
  );

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  api.fetchEasyMode.mockResolvedValue(EASY);
});

it("shows the account's view and remembers it for the next page load", async () => {
  showControls();
  expect(await screen.findByText("easy large")).toBeVisible();
  expect(document.documentElement).toHaveAttribute("data-easy-mode", "on");
  expect(document.documentElement).toHaveAttribute("data-text-size", "large");
  expect(localStorage.getItem("deeptutor.easy-mode")).toBe("on");
});

it("keeps the text size when Easy mode is turned off", async () => {
  api.saveEasyMode.mockResolvedValue({ ...EASY, enabled: false });
  showControls();
  fireEvent.click(await screen.findByText("easy large"));
  expect(await screen.findByText("full large")).toBeVisible();
  expect(api.saveEasyMode).toHaveBeenCalledWith({ enabled: false });
});

it("goes back to the saved view when saving fails", async () => {
  let fail!: (error: Error) => void;
  api.saveEasyMode.mockReturnValue(new Promise((_, reject) => (fail = reject)));
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  showControls();
  fireEvent.click(await screen.findByText("easy large"));
  expect(screen.getByText("full large")).toBeVisible();
  await act(async () => fail(new Error("offline")));
  await waitFor(() => expect(screen.getByText("easy large")).toBeVisible());
  warn.mockRestore();
});
