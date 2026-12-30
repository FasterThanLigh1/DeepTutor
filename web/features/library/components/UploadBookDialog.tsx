"use client";

import { useId, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import Button from "@/shared/ui/Button";
import { Dialog } from "@/shared/ui/Dialog";
import { Field } from "@/shared/ui/Field";
import { library } from "../api";
import { isLargerThan, MAX_BOOK_MB, MAX_COVER_MB, titleFromFilename } from "../books";
import { useAction } from "../hooks";
import { ErrorText, FIELD_CLASS } from "./shared";

const FILE_CLASS = `${FIELD_CLASS} file:mr-3 file:rounded-md file:border-0 file:bg-[var(--muted)] file:px-3 file:py-1 file:text-sm file:font-medium file:text-[var(--foreground)]`;
const MAX_TITLE_CHARACTERS = 300;
const MAX_AUTHOR_CHARACTERS = 200;
const MAX_SUBJECT_CHARACTERS = 80;

export function UploadBookDialog({
  subjects,
  onClose,
  onUploaded,
}: {
  subjects: string[];
  onClose: () => void;
  onUploaded: () => Promise<unknown>;
}) {
  const { t } = useTranslation();
  const formId = useId();
  const subjectsId = useId();
  const [file, setFile] = useState<File | null>(null);
  const [cover, setCover] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [subject, setSubject] = useState("");
  const [askingToDiscard, setAskingToDiscard] = useState(false);
  const { busy, error, run } = useAction();

  const tooLarge = (max: number) => t("Choose a file of at most {{max}} MB.", { max });
  const fileError = file && isLargerThan(file, MAX_BOOK_MB) ? tooLarge(MAX_BOOK_MB) : "";
  const coverError = cover && isLargerThan(cover, MAX_COVER_MB) ? tooLarge(MAX_COVER_MB) : "";
  const hasInput = Boolean(file || cover || title || author || subject);

  const chooseFile = (chosen: File | null) => {
    setFile(chosen);
    if (chosen && !title) setTitle(titleFromFilename(chosen.name));
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!file || fileError || coverError) return;
    void run(async () => {
      await library.submit({ file, title, author, subject, cover });
      await onUploaded();
    });
  };

  const footer = askingToDiscard ? (
    <>
      <p role="alert" className="mr-auto text-sm">
        {t("Discard this upload?")}
      </p>
      <Button variant="secondary" size="sm" autoFocus onClick={() => setAskingToDiscard(false)}>
        {t("Keep editing")}
      </Button>
      <Button variant="danger" size="sm" onClick={onClose}>
        {t("Discard")}
      </Button>
    </>
  ) : (
    <>
      {busy && (
        <p role="status" className="mr-auto text-sm text-[var(--muted-foreground)]">
          {t("Uploading and preparing the book. Large files can take a few minutes.")}
        </p>
      )}
      <Button type="submit" form={formId} loading={busy}>
        {t("Send for review")}
      </Button>
    </>
  );

  return (
    <Dialog
      open
      title={t("Upload book")}
      closeLabel={t("Close")}
      closeOnBackdrop={false}
      busy={busy}
      onClose={() => (hasInput ? setAskingToDiscard(true) : onClose())}
      footer={footer}
    >
      <form id={formId} className="space-y-4" onSubmit={submit}>
        <Field
          label={t("PDF or EPUB file")}
          hint={t("Up to {{max}} MB", { max: MAX_BOOK_MB })}
          error={fileError}
        >
          <input
            type="file"
            required
            data-autofocus
            accept=".pdf,.epub"
            disabled={busy}
            className={FILE_CLASS}
            onChange={(event) => chooseFile(event.target.files?.[0] ?? null)}
          />
        </Field>
        <Field label={t("Title")}>
          <input
            required
            maxLength={MAX_TITLE_CHARACTERS}
            disabled={busy}
            className={FIELD_CLASS}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
        </Field>
        <Field label={t("Author")}>
          <input
            required
            maxLength={MAX_AUTHOR_CHARACTERS}
            disabled={busy}
            className={FIELD_CLASS}
            value={author}
            onChange={(event) => setAuthor(event.target.value)}
          />
        </Field>
        <Field label={t("Subject")}>
          <input
            required
            list={subjectsId}
            maxLength={MAX_SUBJECT_CHARACTERS}
            disabled={busy}
            className={FIELD_CLASS}
            value={subject}
            onChange={(event) => setSubject(event.target.value)}
          />
        </Field>
        <datalist id={subjectsId}>
          {subjects.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
        <Field
          label={t("Cover image")}
          optionalLabel={t("(optional)")}
          hint={t("Without one, the first page of a PDF is used.")}
          error={coverError}
        >
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            disabled={busy}
            className={FILE_CLASS}
            onChange={(event) => setCover(event.target.files?.[0] ?? null)}
          />
        </Field>
        <ErrorText>{error}</ErrorText>
      </form>
    </Dialog>
  );
}
