"use client";

import { useTranslation } from "react-i18next";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { library, type LibraryBook } from "../api";
import { useAction } from "../hooks";
import { ErrorText } from "./shared";

export function RemoveBookDialog({
  book,
  onClose,
  onRemoved,
}: {
  book: LibraryBook;
  onClose: () => void;
  onRemoved: () => Promise<unknown>;
}) {
  const { t } = useTranslation();
  const { busy, error, run } = useAction();
  const isShared = book.status === "approved";

  return (
    <ConfirmDialog
      open
      tone="danger"
      title={t("Remove this book?")}
      confirmLabel={t("Remove")}
      busy={busy}
      onCancel={onClose}
      onConfirm={() =>
        void run(async () => {
          await library.remove(book.id);
          onClose();
          await onRemoved();
        })
      }
    >
      <p className="break-words font-medium text-[var(--foreground)]">{book.title}</p>
      <p className="mt-1">
        {isShared
          ? t("Nobody will be able to read it here anymore. Copies people downloaded are not affected.")
          : t("The uploaded file will be deleted.")}
      </p>
      <ErrorText>{error}</ErrorText>
    </ConfirmDialog>
  );
}
