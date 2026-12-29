"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { Result } from "../api";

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

export function Page({ error, children }: { error: string; children: ReactNode }) {
  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-3xl space-y-4 p-6">
        {error && (
          <p role="alert" className="text-sm text-red-600">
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

export function Score({ result }: { result: Result }) {
  const { t } = useTranslation();
  return (
    <span>
      {result.score}/{result.max_score}
      {result.status === "pending" && ` · ${t("Waiting for grading")}`}
    </span>
  );
}
