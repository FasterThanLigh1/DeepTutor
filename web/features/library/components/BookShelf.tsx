"use client";

import { useState } from "react";
import { useTranslation } from "react-i18next";
import { BookOpen, Loader2, Search, Trash2 } from "lucide-react";
import Button from "@/shared/ui/Button";
import { EmptyState } from "@/shared/ui/EmptyState";
import { IconButton } from "@/shared/ui/IconButton";
import type { LibraryBook } from "../api";
import { filterBooks, subjectsOf } from "../books";
import { useOpenBook } from "../hooks";
import { BookCover } from "./BookCover";
import { RemoveBookDialog } from "./RemoveBookDialog";
import { DownloadLink, ErrorText, FIELD_CLASS } from "./shared";

export const SHELF_GRID_CLASS =
  "grid grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] gap-x-5 gap-y-8 sm:grid-cols-[repeat(auto-fill,minmax(11rem,1fr))]";

function ShelfBook({
  book,
  canRemove,
  onRemove,
}: {
  book: LibraryBook;
  canRemove: boolean;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  const { opening, openError, open } = useOpenBook(book.id);
  const uploadedBy =
    book.uploader_name && t("Uploaded by {{name}}", { name: book.uploader_name });

  return (
    <li className="group relative flex min-w-0 flex-col gap-2">
      <BookCover book={book} />
      <div className="min-w-0">
        <h2 className="line-clamp-2 break-words text-sm font-semibold" title={book.title}>
          {book.title}
        </h2>
        <p className="truncate text-sm text-[var(--muted-foreground)]" title={book.author}>
          {book.author}
        </p>
        {uploadedBy && (
          <p
            className="mt-1 line-clamp-2 break-words text-xs text-[var(--muted-foreground)]"
            title={uploadedBy}
          >
            {uploadedBy}
          </p>
        )}
      </div>
      <div className="mt-auto flex items-center gap-1">
        {/* The button covers the whole book, so a click on the cover reads it too. */}
        <button
          type="button"
          disabled={opening}
          aria-label={`${t("Read book")}: ${book.title}`}
          onClick={() => void open()}
          className="mr-auto inline-flex min-h-8 items-center gap-1.5 text-sm font-medium text-[var(--primary)] after:absolute after:inset-0 after:rounded-lg after:content-[''] group-hover:underline focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-[var(--ring)] focus-visible:after:ring-offset-4 focus-visible:after:ring-offset-[var(--background)]"
        >
          {opening ? (
            <Loader2 aria-hidden size={16} className="animate-spin" />
          ) : (
            <BookOpen aria-hidden size={16} />
          )}
          {t("Read book")}
        </button>
        <span className="relative z-10 flex">
          <DownloadLink book={book} />
          {canRemove && (
            <IconButton
              size="sm"
              label={t("Remove")}
              aria-label={`${t("Remove")}: ${book.title}`}
              icon={<Trash2 aria-hidden size={16} />}
              onClick={onRemove}
            />
          )}
        </span>
      </div>
      <ErrorText>{openError}</ErrorText>
    </li>
  );
}

export function BookShelf({
  books,
  canRemove,
  onChanged,
}: {
  books: LibraryBook[];
  canRemove: boolean;
  onChanged: () => Promise<unknown>;
}) {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const [subject, setSubject] = useState("");
  const [removing, setRemoving] = useState<LibraryBook | null>(null);
  const subjects = subjectsOf(books);
  // The chosen subject can disappear when its last book is removed.
  const activeSubject = subjects.includes(subject) ? subject : "";
  const matches = filterBooks(books, query, activeSubject);

  if (books.length === 0) {
    return (
      <EmptyState
        title={t("No books yet")}
        description={t("Upload a PDF or EPUB. It appears here once an admin approves it.")}
      />
    );
  }
  return (
    <div className="space-y-6">
      <div role="search" className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search
            aria-hidden
            size={16}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted-foreground)]"
          />
          <input
            type="search"
            aria-label={t("Search books")}
            placeholder={t("Search by title, author or subject")}
            className={`${FIELD_CLASS} pl-9`}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
        <select
          aria-label={t("Subject")}
          className={`${FIELD_CLASS} sm:w-56`}
          value={activeSubject}
          onChange={(event) => setSubject(event.target.value)}
        >
          <option value="">{t("All subjects")}</option>
          {subjects.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
      </div>
      {matches.length === 0 ? (
        <EmptyState
          title={t("No books match your search")}
          action={
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setQuery("");
                setSubject("");
              }}
            >
              {t("Clear search")}
            </Button>
          }
        />
      ) : (
        <ul className={SHELF_GRID_CLASS}>
          {matches.map((book) => (
            <ShelfBook
              key={book.id}
              book={book}
              canRemove={canRemove}
              onRemove={() => setRemoving(book)}
            />
          ))}
        </ul>
      )}
      {removing && (
        <RemoveBookDialog
          book={removing}
          onClose={() => setRemoving(null)}
          onRemoved={onChanged}
        />
      )}
    </div>
  );
}
