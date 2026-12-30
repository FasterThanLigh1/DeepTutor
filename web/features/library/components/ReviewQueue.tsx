"use client";

import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Check } from "lucide-react";
import Button from "@/shared/ui/Button";
import { EmptyState } from "@/shared/ui/EmptyState";
import { Field } from "@/shared/ui/Field";
import { library, type LibraryBook } from "../api";
import { useAction, useOpenBook } from "../hooks";
import { BookRow, DownloadLink, ErrorText, FIELD_CLASS, RowList } from "./shared";

const MAX_REASON_CHARACTERS = 1000;

type Reviewed = (book: LibraryBook) => Promise<unknown>;

function RejectForm({
  book,
  onCancel,
  onReviewed,
}: {
  book: LibraryBook;
  onCancel: () => void;
  onReviewed: Reviewed;
}) {
  const { t } = useTranslation();
  const [reason, setReason] = useState("");
  const { busy, error, run } = useAction();

  return (
    <form
      className="max-w-xl space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        void run(async () => onReviewed(await library.reject(book.id, reason)));
      }}
    >
      <Field label={t("Reason for rejecting")} hint={t("The person who uploaded it will see this.")}>
        <textarea
          autoFocus
          required
          rows={3}
          maxLength={MAX_REASON_CHARACTERS}
          disabled={busy}
          className={FIELD_CLASS}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
      </Field>
      <ErrorText>{error}</ErrorText>
      <div className="flex gap-2">
        <Button type="submit" variant="danger" size="sm" loading={busy} disabled={!reason.trim()}>
          {t("Reject book")}
        </Button>
        <Button variant="ghost" size="sm" disabled={busy} onClick={onCancel}>
          {t("Cancel")}
        </Button>
      </div>
    </form>
  );
}

function ReviewRow({ book, onReviewed }: { book: LibraryBook; onReviewed: Reviewed }) {
  const { t } = useTranslation();
  const [rejecting, setRejecting] = useState(false);
  const { opening, openError, open } = useOpenBook(book.id);
  const { busy, error, run } = useAction();

  return (
    <BookRow
      book={book}
      actions={
        <>
          <DownloadLink book={book} />
          <Button variant="ghost" size="sm" loading={opening} onClick={() => void open()}>
            {t("Preview")}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            aria-expanded={rejecting}
            disabled={busy || rejecting}
            onClick={() => setRejecting(true)}
          >
            {t("Reject")}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            loading={busy}
            disabled={rejecting}
            icon={<Check aria-hidden size={16} />}
            onClick={() => void run(async () => onReviewed(await library.approve(book.id)))}
          >
            {t("Approve")}
          </Button>
        </>
      }
    >
      <ErrorText>{error || openError}</ErrorText>
      {rejecting && (
        <RejectForm book={book} onCancel={() => setRejecting(false)} onReviewed={onReviewed} />
      )}
    </BookRow>
  );
}

export function ReviewQueue({ books, onReviewed }: { books: LibraryBook[]; onReviewed: Reviewed }) {
  const { t } = useTranslation();
  if (books.length === 0) {
    return (
      <EmptyState
        title={t("Nothing to review")}
        description={t("Books people upload will wait here for your decision.")}
      />
    );
  }
  return (
    <RowList>
      {books.map((book) => (
        <ReviewRow key={book.id} book={book} onReviewed={onReviewed} />
      ))}
    </RowList>
  );
}
