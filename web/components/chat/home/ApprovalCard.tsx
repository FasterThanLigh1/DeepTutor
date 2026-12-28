"use client";

import { memo, useState } from "react";
import { useTranslation } from "react-i18next";

import InlineMarkdown from "@/components/common/InlineMarkdown";
import MarkdownRenderer from "@/components/common/MarkdownRenderer";
import {
  useCardSubmission,
  type SubmitUserReply,
} from "@/hooks/use-card-submission";
import { REPLY_NOT_DELIVERED } from "@/lib/ask-user-state";
import { Button } from "@/shared/ui/Button";

/** What the user approves: new text as Markdown, or an edit as `+`/`-` lines. */
export interface ChangePreview {
  format: "markdown" | "diff";
  content: string;
}

interface ApprovalQuestion {
  id: string;
  prompt: string;
  /** The first option approves the change. */
  options: { label: string }[];
}

const DIFF_LINE_STYLES: Record<string, string> = {
  "+": "bg-[var(--success-surface)]",
  "-": "bg-[color-mix(in_srgb,var(--destructive)_12%,transparent)]",
};

function DiffLines({ content }: { content: string }) {
  return (
    <div className="text-[14px] leading-relaxed text-[var(--foreground)]">
      {content.split("\n").map((line, index) => (
        <div
          key={index}
          className={`flex gap-2 px-2 ${DIFF_LINE_STYLES[line[0]] ?? ""}`}
        >
          <span className="w-2.5 shrink-0 select-none font-mono">
            {line[0]}
          </span>
          <span className="min-w-0 flex-1 whitespace-pre-wrap break-words">
            {line.slice(1) || " "}
          </span>
        </div>
      ))}
    </div>
  );
}

function PreviewBody({
  preview,
  label,
}: {
  preview: ChangePreview;
  label: string;
}) {
  return (
    <div
      role="region"
      aria-label={label}
      tabIndex={0}
      className="mt-2 max-h-[55vh] overflow-y-auto border-y border-[var(--border)] py-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
    >
      {preview.format === "diff" ? (
        <DiffLines content={preview.content} />
      ) : (
        <MarkdownRenderer content={preview.content} variant="compact" />
      )}
    </div>
  );
}

/** The change as it was proposed, folded away once the user decided. */
export function DecidedChange({
  preview,
  label,
}: {
  preview: ChangePreview;
  label: string;
}) {
  const { t } = useTranslation();
  return (
    <details className="mt-1.5">
      <summary className="w-fit cursor-pointer rounded text-[12.5px] text-[var(--muted-foreground)] hover:text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]">
        {t("Show the change")}
      </summary>
      <PreviewBody preview={preview} label={label} />
    </details>
  );
}

/** Shows one proposed change; the first option approves it, the others do not. */
export const ApprovalCard = memo(function ApprovalCard({
  question,
  preview,
  onSubmit,
}: {
  question: ApprovalQuestion;
  preview: ChangePreview;
  onSubmit: SubmitUserReply;
}) {
  const { t } = useTranslation();
  const { sending, failed, failureMessage, submit } =
    useCardSubmission(onSubmit);
  const [chosen, setChosen] = useState("");

  const choose = (label: string) => {
    setChosen(label);
    void submit({
      text: label,
      answers: [{ questionId: question.id, text: label }],
    });
  };

  return (
    <div className="mt-3 rounded-xl border border-[var(--border)] bg-[var(--card)] px-3.5 py-3 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_4px_14px_rgba(0,0,0,0.04)]">
      <div className="text-[15px] font-medium leading-snug text-[var(--foreground)]">
        <InlineMarkdown content={question.prompt} />
      </div>
      <PreviewBody preview={preview} label={question.prompt} />
      {failed ? (
        <p role="alert" className="mt-2 text-[12.5px] text-[var(--destructive)]">
          {t(failureMessage ?? REPLY_NOT_DELIVERED)}
        </p>
      ) : null}
      <div className="mt-2.5 flex flex-wrap gap-2">
        {question.options.map((option, index) => (
          <Button
            key={option.label}
            size="sm"
            variant={index === 0 ? "primary" : "secondary"}
            loading={sending && chosen === option.label}
            disabled={sending}
            onClick={() => choose(option.label)}
          >
            {option.label}
          </Button>
        ))}
      </div>
    </div>
  );
});
