"use client";

import { Pencil, Upload } from "lucide-react";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { useTranslation } from "react-i18next";
import MarkdownRenderer from "@/components/common/MarkdownRenderer";
import MarkdownFileEditor from "@/components/partners/SoulEditor";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import Button from "@/shared/ui/Button";
import { classroom, type Guideline, type GuidelineStep } from "../api";
import { readGuidelineFile } from "../guideline-file";
import { CARD, MUTED, studentLabel } from "./shared";

type Props = {
  classId: string;
  guideline: Guideline;
  manage: boolean;
  /** Reload the class after a change. */
  reload: () => Promise<unknown>;
};

export default function GuidelineSection({ classId, guideline, manage, reload }: Props) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<string | null>(null);
  /** What to open once the teacher agrees to lose the draft; null closes the editor. */
  const [replacement, setReplacement] = useState<{ text: string | null } | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const editing = draft !== null;
  const unsaved = editing && draft !== guideline.content;

  useEffect(() => {
    if (!unsaved) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsaved]);

  const openText = (text: string | null) => {
    setDraft(text);
    setReplacement(null);
    setError("");
  };
  const requestText = (text: string | null) =>
    unsaved ? setReplacement({ text }) : openText(text);

  const upload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setError("");
    const result = await readGuidelineFile(file);
    if ("text" in result) {
      requestText(result.text);
    } else if (result.problem === "too-large") {
      setError(t("This file is too large for a guideline."));
    } else {
      setError(t("This file could not be read as text. Save it as UTF-8 and upload it again."));
    }
  };

  const save = async () => {
    if (draft === null) return;
    setSaving(true);
    setError("");
    try {
      await classroom.setGuideline(classId, draft);
      await reload();
      setDraft(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className={CARD} aria-labelledby="study-guideline">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id="study-guideline" className="flex-1 font-medium">
          {t("Study guideline")}
        </h2>
        {manage && (
          <>
            {!editing && (
              <Button
                variant="secondary"
                size="sm"
                icon={<Pencil aria-hidden className="h-3.5 w-3.5" />}
                onClick={() => openText(guideline.content)}
              >
                {guideline.content ? t("Edit") : t("Write guideline")}
              </Button>
            )}
            <Button
              variant="secondary"
              size="sm"
              disabled={saving}
              icon={<Upload aria-hidden className="h-3.5 w-3.5" />}
              onClick={() => fileInput.current?.click()}
            >
              {t("Upload .md file")}
            </Button>
            <input
              ref={fileInput}
              type="file"
              accept=".md,.markdown,text/markdown"
              aria-label={t("Upload .md file")}
              className="hidden"
              onChange={upload}
            />
          </>
        )}
      </div>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      {editing ? (
        <>
          <MarkdownFileEditor
            fileName="guideline.md"
            label={t("Study guideline")}
            value={draft}
            onChange={setDraft}
            placeholder={t("1. Learn what IPMS means\n2. Learn what OKR means")}
          />
          <p className={MUTED}>
            {t("Each numbered line is a step that students can tick, and the AI follows their order.")}
          </p>
          <div className="flex gap-2">
            <Button size="sm" loading={saving} disabled={!unsaved} onClick={save}>
              {t("Save")}
            </Button>
            <Button variant="ghost" size="sm" disabled={saving} onClick={() => requestText(null)}>
              {t("Cancel")}
            </Button>
          </div>
        </>
      ) : (
        <GuidelineView
          classId={classId}
          guideline={guideline}
          manage={manage}
          reload={reload}
          onError={setError}
        />
      )}

      <ConfirmDialog
        open={replacement !== null}
        title={t("Discard your changes?")}
        confirmLabel={t("Discard")}
        cancelLabel={t("Keep editing")}
        tone="danger"
        onConfirm={() => openText(replacement?.text ?? null)}
        onCancel={() => setReplacement(null)}
      >
        {t("Your edits to the guideline have not been saved yet.")}
      </ConfirmDialog>
    </section>
  );
}

function GuidelineView({
  classId,
  guideline,
  manage,
  reload,
  onError,
}: Props & { onError: (message: string) => void }) {
  const { t } = useTranslation();
  const [pending, setPending] = useState<{ stepId: string; done: boolean } | null>(null);
  const total = guideline.blocks.filter((block) => block.type === "step").length;

  if (guideline.blocks.length === 0) {
    return (
      <p className={MUTED}>
        {manage
          ? t("Write or upload the steps of this course. The AI guides students in that order.")
          : t("Your teacher has not added a guideline yet. You can start with the quizzes below.")}
      </p>
    );
  }

  const isDone = (step: GuidelineStep) =>
    pending?.stepId === step.id ? pending.done : guideline.done.includes(step.id);

  const tick = async (step: GuidelineStep, done: boolean) => {
    if (pending) return;
    setPending({ stepId: step.id, done });
    onError("");
    try {
      await classroom.tickGuidelineStep(classId, step.id, done);
      await reload();
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e));
    } finally {
      setPending(null);
    }
  };

  return (
    <>
      {!manage && total > 0 && (
        <p role="status" className={`${MUTED} tabular-nums`}>
          {t("{{done}} of {{total}} steps done", { done: guideline.done.length, total })}
        </p>
      )}
      <div className="max-w-[70ch] space-y-3 text-sm">
        {guideline.blocks.map((block, index) =>
          block.type === "text" ? (
            <GuidelineMarkdown key={index} content={block.markdown} />
          ) : (
            <div key={block.id}>
              <label className="flex items-start gap-2">
                {!manage && (
                  <input
                    type="checkbox"
                    className="mt-1.5 h-4 w-4 shrink-0 accent-[var(--primary)]"
                    aria-label={block.title}
                    checked={isDone(block)}
                    onChange={(e) => tick(block, e.target.checked)}
                  />
                )}
                <span className="min-w-5 shrink-0 text-base leading-7 tabular-nums text-[var(--muted-foreground)]">
                  {block.number}.
                </span>
                <GuidelineMarkdown content={block.title} />
              </label>
              {block.markdown && (
                <div className={manage ? "mt-1 pl-7" : "mt-1 pl-[3.25rem]"}>
                  <GuidelineMarkdown content={block.markdown} />
                </div>
              )}
            </div>
          ),
        )}
      </div>
      {manage && total === 0 && (
        <p className={MUTED}>
          {t("There are no steps to tick yet. Start each step on a new line with a number, such as “1. Learn what OKR means”.")}
        </p>
      )}
      {manage && total > 0 && <StudentProgress guideline={guideline} total={total} />}
    </>
  );
}

function GuidelineMarkdown({ content }: { content: string }) {
  return (
    <MarkdownRenderer
      content={content}
      variant="compact"
      allowHtml={false}
      className="min-w-0 !font-sans [&_:is(p,ul,ol)]:!my-0 [&_:is(p,li)]:!text-base [&_:is(p,li)]:!leading-7"
    />
  );
}

function StudentProgress({ guideline, total }: { guideline: Guideline; total: number }) {
  const { t } = useTranslation();
  const students = guideline.students ?? [];
  if (students.length === 0) return null;
  return (
    <div className="space-y-2 border-t border-[var(--border)] pt-3 text-sm">
      <h3 className="font-medium">{t("Student progress")}</h3>
      <ul className="space-y-1">
        {students.map((student) => (
          <li key={student.student} className="flex flex-wrap gap-x-3">
            <span className="min-w-32">{studentLabel(student)}</span>
            <span className="tabular-nums">
              {t("{{done}} of {{total}} steps done", { done: student.done, total })}
            </span>
            {student.next && (
              <span className="text-[var(--muted-foreground)]">
                {t("Next: {{step}}", { step: student.next })}
              </span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
