import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import {
  AskUserOptions,
  extractAskUserPayload,
} from "@/components/chat/home/AskUserOptions";
import { initI18n } from "@/i18n/init";
import type { StreamEvent } from "@/features/chat/model/protocol";

initI18n("en");

const PROMPT = "Save these changes to the study guideline of Management?";

function cardFrom(extraEvents: StreamEvent[] = []) {
  const proposed = {
    type: "tool_result",
    content: "",
    metadata: {
      tool_call_id: "call",
      tool_metadata: {
        ask_user: {
          intro: null,
          questions: [
            {
              id: "class_edit_approval",
              prompt: PROMPT,
              options: [{ label: "Save" }, { label: "Cancel" }],
              allow_free_text: false,
            },
          ],
          preview: { format: "diff", content: "-1. KPI\n+1. Learn KPIs" },
        },
      },
    },
  } as unknown as StreamEvent;
  const data = extractAskUserPayload([proposed, ...extraEvents]);
  if (!data) throw new Error("The card was not found");
  return data;
}

describe("a card that asks to approve a change", () => {
  it("shows the change and answers with one press", async () => {
    const submit = vi.fn();
    render(<AskUserOptions data={cardFrom()} onSubmit={submit} />);

    expect(screen.getByText("1. Learn KPIs")).toBeVisible();
    expect(screen.queryByRole("button", { name: "Skip" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(submit).toHaveBeenCalledWith({
      text: "Save",
      answers: [{ questionId: "class_edit_approval", text: "Save" }],
    });
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
  });

  it("opens again when the answer was not delivered", async () => {
    render(<AskUserOptions data={cardFrom()} onSubmit={() => false} />);
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(await screen.findByRole("alert")).toBeVisible();
    expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
  });

  it("keeps the decision and folds the change once answered", () => {
    const resolved = {
      type: "progress",
      content: "",
      metadata: {
        ask_user_resolved: true,
        ask_user_tool_call_id: "call",
        answers: [{ questionId: "class_edit_approval", text: "Save" }],
      },
    } as unknown as StreamEvent;
    render(<AskUserOptions data={cardFrom([resolved])} onSubmit={vi.fn()} />);
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
    expect(screen.getByText("Save")).toBeVisible();
    expect(screen.getByText("Show the change")).toBeVisible();
    expect(screen.getByText("1. Learn KPIs")).not.toBeVisible();
  });
});
