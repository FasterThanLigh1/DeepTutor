"use client";

import { useState } from "react";
import { useTranslation } from "react-i18next";

/** The page a typed value means, kept inside the document, or null. */
export function pageFromInput(value: string, total: number): number | null {
  const text = value.trim();
  if (!/^\d+$/.test(text)) return null;
  return Math.min(Math.max(1, Number(text)), total);
}

/** Current page of a PDF. Typing a number and pressing Enter goes there. */
export function ReaderPageField({
  page,
  total,
  onGoTo,
}: {
  page: number;
  total: number;
  onGoTo: (page: number) => void;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<string | null>(null);

  const submit = () => {
    const target = pageFromInput(draft ?? "", total);
    setDraft(null);
    if (target !== null && target !== page) onGoTo(target);
  };

  return (
    <span className="flex shrink-0 items-center gap-1 px-1 text-xs tabular-nums text-[var(--muted-foreground)]">
      <input
        type="text"
        inputMode="numeric"
        autoComplete="off"
        aria-label={t("Go to page")}
        value={draft ?? String(page)}
        onFocus={(event) => event.currentTarget.select()}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => setDraft(null)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            submit();
          }
          if (event.key === "Escape" && draft !== null) {
            event.stopPropagation();
            setDraft(null);
          }
        }}
        style={{ width: `calc(${String(total).length}ch + 1rem)` }}
        className="h-6 rounded-md border border-[var(--border)] bg-[var(--background)] text-center text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
      />
      <span>/ {total}</span>
    </span>
  );
}
