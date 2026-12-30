"use client";

import { useState } from "react";
import { useTranslation } from "react-i18next";
import { LibraryBig, Upload } from "lucide-react";
import { FeaturePage, PageHeader } from "@/components/layout/FeaturePage";
import Button from "@/shared/ui/Button";
import { InlineAlert } from "@/shared/ui/InlineAlert";
import { Skeleton } from "@/shared/ui/Skeleton";
import type { LibraryBook } from "../api";
import { subjectsOf } from "../books";
import { useLibrary } from "../hooks";
import { BookShelf, SHELF_GRID_CLASS } from "./BookShelf";
import { ReviewQueue } from "./ReviewQueue";
import { Submissions } from "./Submissions";
import { UploadBookDialog } from "./UploadBookDialog";

type View = "books" | "submissions" | "review";

const SKELETON_BOOKS = 6;

function LoadingShelf() {
  const { t } = useTranslation();
  return (
    <div role="status" aria-label={t("Loading...")} className={SHELF_GRID_CLASS}>
      {Array.from({ length: SKELETON_BOOKS }, (_, index) => (
        <div key={index} className="space-y-2">
          <Skeleton className="aspect-[5/7] w-full rounded-lg" />
          <Skeleton className="h-4 w-4/5" />
          <Skeleton className="h-4 w-1/2" />
        </div>
      ))}
    </div>
  );
}

function ViewSwitch({
  views,
  current,
  onSelect,
}: {
  views: { id: View; label: string; count: number }[];
  current: View;
  onSelect: (view: View) => void;
}) {
  const { t } = useTranslation();
  return (
    <div
      role="group"
      aria-label={t("Shared Library")}
      className="mb-6 flex gap-5 overflow-x-auto border-b border-[var(--border)]"
    >
      {views.map(({ id, label, count }) => (
        <button
          key={id}
          type="button"
          aria-pressed={current === id}
          onClick={() => onSelect(id)}
          className={`-mb-px shrink-0 border-b-2 px-1 pb-2.5 pt-1 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--ring)] ${
            current === id
              ? "border-[var(--primary)] text-[var(--foreground)]"
              : "border-transparent text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
          }`}
        >
          {label}
          {count > 0 && <span className="ml-1.5 tabular-nums">{count}</span>}
        </button>
      ))}
    </div>
  );
}

export default function LibraryPage() {
  const { t } = useTranslation();
  const { lists, error, reload } = useLibrary();
  const [view, setView] = useState<View>("books");
  const [notice, setNotice] = useState("");
  const [uploading, setUploading] = useState(false);

  const select = (next: View) => {
    setView(next);
    setNotice("");
  };
  const uploaded = async () => {
    await reload();
    setUploading(false);
    setView("submissions");
    setNotice(t("Your book was sent for review."));
  };
  const reviewed = async (book: LibraryBook) => {
    await reload();
    setNotice(
      book.status === "approved"
        ? t("{{title}} is now in the Shared Library.", { title: book.title })
        : t("{{title}} was rejected.", { title: book.title }),
    );
  };

  return (
    <FeaturePage>
      <PageHeader
        title={t("Shared Library")}
        icon={LibraryBig}
        action={
          <Button
            size="sm"
            disabled={!lists}
            icon={<Upload aria-hidden size={16} />}
            onClick={() => setUploading(true)}
          >
            {t("Upload book")}
          </Button>
        }
      />
      {error && (
        <InlineAlert
          tone="danger"
          className="mb-6"
          action={
            <Button variant="secondary" size="sm" onClick={() => void reload()}>
              {t("Try again")}
            </Button>
          }
        >
          {error}
        </InlineAlert>
      )}
      {!lists && !error && <LoadingShelf />}
      {lists && (
        <>
          <ViewSwitch
            current={view}
            onSelect={select}
            views={[
              { id: "books", label: t("Books"), count: 0 },
              { id: "submissions", label: t("Your uploads"), count: lists.submissions.length },
              ...(lists.canReview
                ? [{ id: "review" as const, label: t("To review"), count: lists.pending.length }]
                : []),
            ]}
          />
          {notice && (
            <InlineAlert tone="success" className="mb-6">
              {notice}
            </InlineAlert>
          )}
          {view === "books" && (
            <BookShelf books={lists.books} canRemove={lists.canReview} onChanged={reload} />
          )}
          {view === "submissions" && <Submissions books={lists.submissions} onChanged={reload} />}
          {view === "review" && <ReviewQueue books={lists.pending} onReviewed={reviewed} />}
        </>
      )}
      {uploading && (
        <UploadBookDialog
          subjects={subjectsOf(lists?.books ?? [])}
          onClose={() => setUploading(false)}
          onUploaded={uploaded}
        />
      )}
    </FeaturePage>
  );
}
