"use client";

import { useState } from "react";
import { useTranslation } from "react-i18next";
import Button from "@/shared/ui/Button";
import { EmptyState } from "@/shared/ui/EmptyState";
import { StatusChip } from "@/shared/ui/StatusChip";
import type { LibraryBook } from "../api";
import { RemoveBookDialog } from "./RemoveBookDialog";
import { BookRow, RowList } from "./shared";

export function Submissions({
  books,
  onChanged,
}: {
  books: LibraryBook[];
  onChanged: () => Promise<unknown>;
}) {
  const { t } = useTranslation();
  const [removing, setRemoving] = useState<LibraryBook | null>(null);

  if (books.length === 0) {
    return (
      <EmptyState
        title={t("No uploads waiting")}
        description={t("Books you upload stay here until an admin approves them.")}
      />
    );
  }
  return (
    <>
      <RowList>
        {books.map((book) => (
          <BookRow
            key={book.id}
            book={{ ...book, uploader_name: "" }}
            status={
              book.status === "rejected" ? (
                <StatusChip tone="danger">{t("Rejected")}</StatusChip>
              ) : (
                <StatusChip tone="warning">{t("Waiting for review")}</StatusChip>
              )
            }
            actions={
              <Button variant="ghost" size="sm" onClick={() => setRemoving(book)}>
                {t("Remove")}
              </Button>
            }
          >
            {book.reason && (
              <p className="max-w-prose whitespace-pre-wrap break-words text-sm">
                {t("Reason for rejecting")}: {book.reason}
              </p>
            )}
          </BookRow>
        ))}
      </RowList>
      {removing && (
        <RemoveBookDialog
          book={removing}
          onClose={() => setRemoving(null)}
          onRemoved={onChanged}
        />
      )}
    </>
  );
}
