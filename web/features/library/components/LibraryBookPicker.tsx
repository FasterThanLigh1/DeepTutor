"use client";

import { useEffect, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { ChevronDown, LibraryBig, X } from "lucide-react";
import { formatBytes } from "@/lib/doc-attachments";
import Button from "@/shared/ui/Button";
import { EmptyState } from "@/shared/ui/EmptyState";
import { IconButton } from "@/shared/ui/IconButton";
import { Skeleton } from "@/shared/ui/Skeleton";
import { library, type LibraryBook } from "../api";
import { filterBooks, isFormatAccepted } from "../books";
import { useAction } from "../hooks";
import { BookCover } from "./BookCover";
import { ErrorText, FIELD_CLASS } from "./shared";

type UploadPolicy = Parameters<typeof isFormatAccepted>[1];

function BookSummary({ book, accepted }: { book: LibraryBook; accepted: boolean }) {
  const { t } = useTranslation();
  return (
    <span className="min-w-0 flex-1">
      <span className="block break-words text-[13px] font-medium text-[var(--foreground)]">
        {book.title}
      </span>
      <span className="block break-words text-xs text-[var(--muted-foreground)]">
        {book.author} · {book.format.toUpperCase()} · {formatBytes(book.byte_size)}
      </span>
      {!accepted && (
        <span className="block text-xs text-[var(--destructive)]">
          {t("This index engine cannot use this file type.")}
        </span>
      )}
    </span>
  );
}

function BookChoices({
  selected,
  onChange,
  uploadPolicy,
  disabled,
}: {
  selected: LibraryBook[];
  onChange: (books: LibraryBook[]) => void;
  uploadPolicy: UploadPolicy;
  disabled: boolean;
}) {
  const { t } = useTranslation();
  const [books, setBooks] = useState<LibraryBook[] | null>(null);
  const [query, setQuery] = useState("");
  const { error, run } = useAction();
  const load = () => run(async () => setBooks((await library.books()).books));

  useEffect(() => {
    void load();
    // Load once, each time the list is opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (error) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 p-3">
        <ErrorText>{error}</ErrorText>
        <Button variant="secondary" size="sm" onClick={() => void load()}>
          {t("Try again")}
        </Button>
      </div>
    );
  }
  if (!books) {
    return (
      <div role="status" aria-label={t("Loading...")} className="space-y-3 p-3">
        <Skeleton className="h-9 w-full" />
        <Skeleton className="h-14 w-full" />
        <Skeleton className="h-14 w-full" />
      </div>
    );
  }
  if (books.length === 0) {
    return (
      <EmptyState
        compact
        title={t("No books yet")}
        action={
          <a
            href="/library"
            target="_blank"
            rel="noreferrer"
            className="rounded text-sm font-medium text-[var(--primary)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
          >
            {t("Upload book")}
          </a>
        }
      />
    );
  }

  const chosenIds = new Set(selected.map((book) => book.id));
  const matches = filterBooks(books, query, "");
  const toggle = (book: LibraryBook) =>
    onChange(
      chosenIds.has(book.id)
        ? selected.filter((item) => item.id !== book.id)
        : [...selected, book],
    );

  return (
    <>
      <div className="border-b border-[var(--border)] p-3">
        <input
          type="search"
          aria-label={t("Search books")}
          placeholder={t("Search by title, author or subject")}
          className={FIELD_CLASS}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>
      {matches.length === 0 ? (
        <EmptyState
          compact
          title={t("No books match your search")}
          action={
            <Button variant="secondary" size="sm" onClick={() => setQuery("")}>
              {t("Clear search")}
            </Button>
          }
        />
      ) : (
        <ul className="max-h-72 divide-y divide-[var(--border)] overflow-y-auto">
          {matches.map((book) => {
            const accepted = isFormatAccepted(book, uploadPolicy);
            const chosen = chosenIds.has(book.id);
            const locked = disabled || (!accepted && !chosen);
            return (
              <li key={book.id}>
                <label
                  className={`flex items-center gap-3 px-3 py-2.5 transition-colors ${
                    locked ? "cursor-not-allowed" : "cursor-pointer hover:bg-[var(--muted)]"
                  }`}
                >
                  <input
                    type="checkbox"
                    aria-label={book.title}
                    checked={chosen}
                    disabled={locked}
                    onChange={() => toggle(book)}
                    className="h-4 w-4 shrink-0 accent-[var(--primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
                  />
                  <BookCover book={book} small />
                  <BookSummary book={book} accepted={accepted} />
                </label>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

/** Pick approved Shared Library books to copy into a knowledge base. */
export function LibraryBookPicker({
  selected,
  onChange,
  uploadPolicy,
  disabled = false,
}: {
  selected: LibraryBook[];
  onChange: (books: LibraryBook[]) => void;
  uploadPolicy: UploadPolicy;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const panelId = useId();

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant="secondary"
          size="sm"
          disabled={disabled}
          aria-expanded={open}
          aria-controls={open ? panelId : undefined}
          icon={<LibraryBig aria-hidden size={16} />}
          onClick={() => setOpen(!open)}
        >
          {t("Choose from Shared Library")}
          <ChevronDown
            aria-hidden
            size={14}
            className={`transition-transform motion-reduce:transition-none ${open ? "rotate-180" : ""}`}
          />
        </Button>
        {selected.length > 0 && (
          <span role="status" className="text-xs text-[var(--muted-foreground)]">
            {t("{{count}} selected", { count: selected.length })}
          </span>
        )}
      </div>
      {open && (
        <div
          id={panelId}
          className="overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--background)]"
        >
          <BookChoices
            selected={selected}
            onChange={onChange}
            uploadPolicy={uploadPolicy}
            disabled={disabled}
          />
        </div>
      )}
      {!open && selected.length > 0 && (
        <ul className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
          {selected.map((book) => (
            <li key={book.id} className="flex items-center gap-3 py-2">
              <BookSummary book={book} accepted={isFormatAccepted(book, uploadPolicy)} />
              <IconButton
                size="sm"
                label={t("Remove")}
                aria-label={`${t("Remove")}: ${book.title}`}
                disabled={disabled}
                icon={<X aria-hidden size={16} />}
                onClick={() => onChange(selected.filter((item) => item.id !== book.id))}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
