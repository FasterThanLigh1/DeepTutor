"use client";

import { useTranslation } from "react-i18next";
import { useIsEasyMode } from "../EasyModeContext";
import { EasyNavLinks } from "./EasyNavLinks";

/** The short menu on a phone. */
export function EasyBottomTabs() {
  const { t } = useTranslation();
  if (!useIsEasyMode()) return null;
  return (
    <nav
      aria-label={t("Main menu")}
      className="flex shrink-0 border-t border-[var(--border)] bg-[var(--background)] p-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] md:hidden"
    >
      <EasyNavLinks
        className="flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-[10px] text-center text-[0.8rem] font-medium"
        activeClassName="font-bold text-[var(--primary)]"
      />
    </nav>
  );
}
