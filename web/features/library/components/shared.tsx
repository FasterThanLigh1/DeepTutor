"use client";

import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Download } from "lucide-react";
import { formatBytes } from "@/lib/doc-attachments";
import Tooltip from "@/shared/ui/Tooltip";
import { library, type LibraryBook } from "../api";
import { BookCover } from "./BookCover";

export const FIELD_CLASS =
  "w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] disabled:opacity-60";

export function ErrorText({ children }: { children: string }) {
  if (!children) return null;
  return (
    <p role="alert" className="text-sm text-[var(--destructive)]">
      {children}
    </p>
  );
}

export function DownloadLink({ book }: { book: LibraryBook }) {
  const { t } = useTranslation();
  return (
    <Tooltip label={t("Download")}>
      <a
        href={library.fileUrl(book.id)}
        download
        aria-label={`${t("Download")}: ${book.title}`}
        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--muted-foreground)] transition-colors hover:bg-[var(--muted)] hover:text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
      >
        <Download aria-hidden size={16} />
      </a>
    </Tooltip>
  );
}

/** One submitted book: cover and details, its actions, and anything below them. */
export function BookRow({
  book,
  status,
  actions,
  children,
}: {
  book: LibraryBook;
  status?: ReactNode;
  actions: ReactNode;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <li className="space-y-3 py-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <BookCover book={book} small />
        <div className="min-w-0 flex-[1_1_14rem] space-y-0.5">
          <p className="flex flex-wrap items-center gap-2">
            <span className="break-words text-sm font-semibold">{book.title}</span>
            {status}
          </p>
          <p className="break-words text-sm text-[var(--muted-foreground)]">
            {book.author} · {book.subject}
          </p>
          <p className="break-words text-xs text-[var(--muted-foreground)]">
            {[
              book.uploader_name && t("Uploaded by {{name}}", { name: book.uploader_name }),
              book.format.toUpperCase(),
              formatBytes(book.byte_size),
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">{actions}</div>
      </div>
      {children}
    </li>
  );
}

export function RowList({ children }: { children: ReactNode }) {
  return (
    <ul className="divide-y divide-[var(--border)] border-y border-[var(--border)]">{children}</ul>
  );
}
