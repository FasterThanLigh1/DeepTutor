import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { classroom, type Guideline } from "@/features/classroom/api";
import GuidelineSection from "@/features/classroom/components/GuidelineSection";
import { readGuidelineFile } from "@/features/classroom/guideline-file";

vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

const guideline: Guideline = {
  content: "1. Learn IPMS\n2. Learn OKR",
  blocks: [
    { type: "step", id: "a", number: 1, title: "Learn IPMS", markdown: "" },
    { type: "step", id: "b", number: 2, title: "Learn OKR", markdown: "" },
  ],
  done: ["a"],
};
const reload = vi.fn(async () => undefined);

function show(manage: boolean) {
  render(<GuidelineSection classId="c1" guideline={guideline} manage={manage} reload={reload} />);
  return userEvent.setup();
}

beforeEach(() => {
  vi.restoreAllMocks();
  reload.mockClear();
});

it("lets a student tick a step, but not edit", async () => {
  const tick = vi.spyOn(classroom, "tickGuidelineStep").mockResolvedValue({});
  const user = show(false);
  expect(screen.getByRole("checkbox", { name: "Learn IPMS" })).toBeChecked();
  expect(screen.queryByRole("button")).toBeNull();
  await user.click(screen.getByRole("checkbox", { name: "Learn OKR" }));
  expect(tick).toHaveBeenCalledWith("c1", "b", true);
  await waitFor(() => expect(reload).toHaveBeenCalled());
});

it("loads an uploaded file into the editor and asks before discarding it", async () => {
  const save = vi.spyOn(classroom, "setGuideline").mockResolvedValue({});
  const user = show(true);
  expect(screen.queryByRole("checkbox")).toBeNull();
  await user.upload(
    screen.getByLabelText("Upload .md file", { selector: "input" }),
    new File(["1. Từ tệp"], "g.md", { type: "text/markdown" }),
  );
  const editor = await screen.findByRole("textbox", { name: "Study guideline" });
  expect(editor).toHaveValue("1. Từ tệp");
  expect(save).not.toHaveBeenCalled();

  await user.click(screen.getByRole("button", { name: "Cancel" }));
  await user.click(screen.getByRole("button", { name: "Keep editing" }));
  await user.click(screen.getByRole("button", { name: "Save" }));
  expect(save).toHaveBeenCalledWith("c1", "1. Từ tệp");
  await waitFor(() => expect(screen.queryByRole("textbox")).toBeNull());
});

it("keeps the text and shows the reason when saving fails", async () => {
  vi.spyOn(classroom, "setGuideline").mockRejectedValue(new Error("Too long"));
  const user = show(true);
  await user.click(screen.getByRole("button", { name: "Edit" }));
  await user.type(screen.getByRole("textbox"), "!");
  await user.click(screen.getByRole("button", { name: "Save" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Too long");
  expect(screen.getByRole("textbox")).toHaveValue(`${guideline.content}!`);
});

it("refuses files that are too large or not UTF-8 text", async () => {
  expect(await readGuidelineFile(new Blob(["x".repeat(100_001)]))).toEqual({ problem: "too-large" });
  expect(await readGuidelineFile(new Blob([new Uint8Array([0xff, 0xfe, 0x31])]))).toEqual({
    problem: "not-text",
  });
});
