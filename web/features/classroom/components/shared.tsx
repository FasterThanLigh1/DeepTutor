"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { Priority, Result } from "../api";

export const FIELD =
  "rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-1.5 text-sm";
export const CARD = "space-y-3 rounded-xl border border-[var(--border)] p-4";
export const MUTED = "text-sm text-[var(--muted-foreground)]";

/** Load data, reload it after each change, and show whatever went wrong. */
export function useLoad<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const reload = useCallback(
    () =>
      load()
        .then(setData)
        .catch((e: Error) => setError(e.message)),
    [load],
  );
  useEffect(() => {
    void reload();
  }, [reload]);

  const act = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError("");
    try {
      await action();
      await reload();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      return false;
    } finally {
      setBusy(false);
    }
  };

  return { data, error, busy, act, reload };
}

/** Scroll to the element the page link points at, and open it if it folds. */
export function useLinkTarget<T extends HTMLElement>(id: string) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element || window.location.hash !== `#${id}`) return;
    if (element instanceof HTMLDetailsElement) element.open = true;
    element.scrollIntoView({ block: "center" });
  }, [id]);
  return ref;
}

export const PRIORITY_LABELS: Record<Exclude<Priority, "none">, string> = {
  required: "Required class",
  recommended: "Recommended class",
};

export const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]";

export const classHref = (classId: string, anchor = "") =>
  `/classes/${encodeURIComponent(classId)}${anchor && `#${anchor}`}`;

export const studentAnchor = (studentId: string) => `student-${studentId}`;
export const submissionAnchor = (submissionId: string) => `submission-${submissionId}`;

export function Page({
  error,
  wide = false,
  children,
}: {
  error: string;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="h-full overflow-y-auto">
      <div className={`mx-auto space-y-4 p-6 ${wide ? "max-w-5xl" : "max-w-3xl"}`}>
        {error && (
          <p role="alert" className="text-sm text-[var(--destructive)]">
            {error}
          </p>
        )}
        {children}
      </div>
    </div>
  );
}

/** The username, with the full name beside it when there is one. */
export function studentLabel({ username, full_name }: { username: string; full_name?: string }) {
  return full_name ? `${username} (${full_name})` : username;
}

/** The due date in the reader's language, in red once a quiz still to do is late. */
export function DueDate({ day, open }: { day: string; open: boolean }) {
  const { t, i18n } = useTranslation();
  const endOfDay = new Date(`${day}T23:59:59`);
  const late = open && endOfDay < new Date();
  return (
    <span className={late ? "text-sm text-[var(--destructive)]" : MUTED}>
      {t("Due {{date}}", { date: endOfDay.toLocaleDateString(i18n.language) })}
    </span>
  );
}

export function Score({ result }: { result: Result }) {
  const { t } = useTranslation();
  return (
    <span>
      {result.score}/{result.max_score}
      {result.status === "pending" && ` · ${t("Waiting for grading")}`}
    </span>
  );
}
