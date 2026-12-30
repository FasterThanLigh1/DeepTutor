"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { readingCollectionRoute } from "@/lib/learning-routes";
import { library, type LibraryBook } from "./api";

export type LibraryLists = {
  books: LibraryBook[];
  submissions: LibraryBook[];
  pending: LibraryBook[];
  canReview: boolean;
};

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

async function loadLists(): Promise<LibraryLists> {
  const [shelf, mine] = await Promise.all([library.books(), library.submissions()]);
  const waiting = shelf.can_review ? await library.pending() : { books: [] };
  return {
    books: shelf.books,
    submissions: mine.books,
    pending: waiting.books,
    canReview: shelf.can_review,
  };
}

export function useLibrary() {
  const [lists, setLists] = useState<LibraryLists | null>(null);
  const [error, setError] = useState("");

  const reload = useCallback(
    () =>
      loadLists().then(
        (next) => {
          setLists(next);
          setError("");
        },
        (e: unknown) => setError(messageOf(e)),
      ),
    [],
  );
  useEffect(() => {
    void reload();
  }, [reload]);

  return { lists, error, reload };
}

/** Run one action at a time and keep its error beside the control that caused it. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError("");
    try {
      await action();
      return true;
    } catch (e) {
      setError(messageOf(e));
      return false;
    } finally {
      setBusy(false);
    }
  };

  return { busy, error, run };
}

export function useOpenBook(bookId: string) {
  const router = useRouter();
  const { busy, error, run } = useAction();
  const open = () =>
    run(async () => {
      const { workspace_id } = await library.open(bookId);
      router.push(readingCollectionRoute(workspace_id));
    });
  return { opening: busy, openError: error, open };
}
