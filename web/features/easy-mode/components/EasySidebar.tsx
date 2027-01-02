"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus, Settings } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { useSidebarDrawer } from "@/components/layout/AppShell";
import type { SidebarShellProps } from "@/components/sidebar/SidebarShell";
import { NotificationBell } from "@/features/classroom/components/NotificationBell";
import { isNoteSession } from "@/lib/mastery-session";
import { isLearningSession } from "@/lib/navigation";
import type { SessionSummary } from "@/lib/session-api";
import { navigateTask } from "@/lib/workspace-scope";
import { useCanAsk } from "../destinations";
import { EasyNavLinks } from "./EasyNavLinks";

const QUESTIONS_PER_PAGE = 20;
const ROW =
  "flex min-h-12 w-full items-center gap-3 rounded-[10px] px-3 py-1.5 text-left text-base transition-colors hover:bg-[var(--muted)]";

function isEarlierQuestion(session: SessionSummary): boolean {
  return (
    !session.preferences?.archived &&
    !session.preferences?.parent_session_id &&
    !isNoteSession(session) &&
    !isLearningSession(session)
  );
}

/** The short menu. On a phone the four places are in the bottom tabs instead. */
export function EasySidebar({
  sessions = [],
  activeSessionId = null,
  onNewChat,
  onSelectSession,
  footerSlot,
}: SidebarShellProps) {
  const { t } = useTranslation();
  const router = useRouter();
  const drawer = useSidebarDrawer();
  const canAsk = useCanAsk();
  const [visibleCount, setVisibleCount] = useState(QUESTIONS_PER_PAGE);
  const questions = sessions
    .filter(isEarlierQuestion)
    .sort((first, second) => second.updated_at - first.updated_at);

  const startNewQuestion = () => {
    drawer?.close();
    onNewChat?.();
    navigateTask("/chat", router.push);
  };

  return (
    <aside
      aria-label={t("Menu")}
      className="dt-product-sidebar dt-easy-sidebar flex h-dvh w-[16rem] shrink-0 flex-col border-r border-[var(--border)] bg-[var(--secondary)] max-md:w-[20rem] max-md:max-w-[88vw]"
    >
      <div className="flex shrink-0 items-center justify-between px-5 pb-3 pt-4">
        <Link href="/" prefetch={false} onClick={drawer?.close} className="dt-brand-link">
          <BrandLogo className="h-9" />
        </Link>
        <NotificationBell />
      </div>

      <nav aria-label={t("Main menu")} className="shrink-0 space-y-1 px-3 max-md:hidden">
        <EasyNavLinks
          className={`${ROW} font-medium`}
          activeClassName="bg-[var(--primary)] text-[var(--primary-foreground)] hover:bg-[var(--primary)]"
        />
      </nav>

      <div className="mt-3 min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-3">
        {canAsk ? (
          <button type="button" onClick={startNewQuestion} className={`${ROW} font-medium`}>
            <Plus aria-hidden className="size-[1.3rem] shrink-0" />
            {t("New question")}
          </button>
        ) : null}
        {questions.length ? (
          <>
            <h2 className="px-3 pb-1 pt-4 text-[0.9rem] text-[var(--muted-foreground)]">
              {t("Earlier questions")}
            </h2>
            <ul>
              {questions.slice(0, visibleCount).map((session) => (
                <li key={session.session_id}>
                  <button
                    type="button"
                    aria-current={session.session_id === activeSessionId ? "page" : undefined}
                    onClick={() => {
                      drawer?.close();
                      void onSelectSession?.(session.session_id);
                    }}
                    className={`${ROW} aria-[current=page]:bg-[var(--muted)] aria-[current=page]:font-medium`}
                  >
                    <span className="line-clamp-2">{session.title || t("New question")}</span>
                  </button>
                </li>
              ))}
            </ul>
            {questions.length > visibleCount ? (
              <button
                type="button"
                onClick={() => setVisibleCount((count) => count + QUESTIONS_PER_PAGE)}
                className={`${ROW} font-medium text-[var(--primary)]`}
              >
                {t("Show more")}
              </button>
            ) : null}
          </>
        ) : null}
      </div>

      <div className="dt-easy-account shrink-0 border-t border-[var(--border)] p-3">
        <Link
          href="/preferences"
          prefetch={false}
          onClick={drawer?.close}
          className={`${ROW} font-medium`}
        >
          <Settings aria-hidden className="size-[1.3rem] shrink-0" />
          {t("Settings")}
        </Link>
        {typeof footerSlot === "function" ? footerSlot(false) : footerSlot}
      </div>
    </aside>
  );
}
