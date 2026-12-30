"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { Bell } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useSidebarDrawer } from "@/components/layout/AppShell";
import { useAuthStatus } from "@/hooks/useAuthStatus";
import { formatRelativeTime } from "@/lib/relative-time";
import { navigateTask } from "@/lib/workspace-scope";
import Tooltip from "@/shared/ui/Tooltip";
import { classroom, type Notification } from "../api";
import { submissionAnchor } from "./shared";

const POLL_MS = 60_000;
const PANEL_WIDTH_PX = 320;
const PANEL_MARGIN_PX = 8;
const LARGEST_SHOWN_COUNT = 99;

const SENTENCES: Record<Notification["kind"], string> = {
  student_added: "You were added to {{class}}",
  teacher_assigned: "You are now the teacher of {{class}}",
  certificate_issued: "You received a certificate for {{class}}",
  answers_to_mark: "New answers to mark in {{quiz}}",
  quiz_graded: "{{quiz}} has been graded",
};

const FOCUS_RING =
  "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--ring)]";

function hrefOf(item: Notification): string {
  const classHref = `/classes/${encodeURIComponent(item.class_id)}`;
  switch (item.kind) {
    case "certificate_issued":
      return "/classes/certificates";
    case "quiz_graded":
      return item.quiz_id ? `/classes/quizzes/${encodeURIComponent(item.quiz_id)}` : classHref;
    case "answers_to_mark":
      return item.submission_id
        ? `${classHref}#${submissionAnchor(item.submission_id)}`
        : classHref;
    default:
      return classHref;
  }
}

/** Absent without multi-user login or a classroom role, like the Classes link. */
export function NotificationBell({ className = "" }: { className?: string }) {
  const { canUseClasses } = useAuthStatus();
  return canUseClasses ? <Bellbox className={className} /> : null;
}

function Bellbox({ className }: { className: string }) {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const drawer = useSidebarDrawer();
  const panelId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{ top: number; left: number; width: number } | null>(null);
  const [inbox, setInbox] = useState<{ items: Notification[]; unread: number } | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [markFailed, setMarkFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const open = position !== null;
  const unread = inbox?.unread ?? 0;

  const load = useCallback(
    () =>
      classroom.notifications().then(
        (next) => {
          setInbox(next);
          setLoadFailed(false);
        },
        () => setLoadFailed(true),
      ),
    [],
  );

  useEffect(() => {
    void load();
    const timer = setInterval(() => void load(), POLL_MS);
    return () => clearInterval(timer);
  }, [load]);

  useEffect(() => {
    if (!open) return;
    panelRef.current?.focus();
    const isInside = (target: EventTarget | null) =>
      panelRef.current?.contains(target as Node) || triggerRef.current?.contains(target as Node);
    const dismiss = (event: Event) => {
      if (!isInside(event.target)) setPosition(null);
    };
    const keys = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      // Keeps the mobile drawer behind the panel open.
      event.stopPropagation();
      setPosition(null);
      triggerRef.current?.focus();
    };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    document.addEventListener("keydown", keys);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
      document.removeEventListener("keydown", keys);
    };
  }, [open]);

  const toggle = () => {
    if (open) return setPosition(null);
    const rect = triggerRef.current!.getBoundingClientRect();
    const width = Math.min(PANEL_WIDTH_PX, window.innerWidth - 2 * PANEL_MARGIN_PX);
    const rightmost = window.innerWidth - width - PANEL_MARGIN_PX;
    setPosition({
      top: rect.bottom + 4,
      left: Math.max(PANEL_MARGIN_PX, Math.min(rect.left, rightmost)),
      width,
    });
    setMarkFailed(false);
    void load();
  };

  const mark = async (request: () => Promise<unknown>) => {
    setBusy(true);
    setMarkFailed(false);
    try {
      await request();
      return true;
    } catch {
      setMarkFailed(true);
      return false;
    } finally {
      await load();
      setBusy(false);
    }
  };

  const openItem = async (item: Notification) => {
    if (!item.read && !(await mark(() => classroom.markNotificationRead(item.id)))) return;
    setPosition(null);
    drawer?.close();
    navigateTask(hrefOf(item), router.push);
  };

  const label = unread ? t("Notifications, {{unread}} unread", { unread }) : t("Notifications");

  return (
    <>
      <Tooltip label={t("Notifications")} side="bottom" suppressed={open}>
        <button
          ref={triggerRef}
          type="button"
          aria-label={label}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-controls={open ? panelId : undefined}
          onClick={toggle}
          className={`dt-nav-icon relative ${FOCUS_RING} ${className}`}
        >
          <Bell size={16} strokeWidth={1.7} />
          {unread > 0 && (
            <span
              aria-hidden
              className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--primary)] px-1 text-[10px] font-semibold tabular-nums text-[var(--primary-foreground)]"
            >
              {unread > LARGEST_SHOWN_COUNT ? `${LARGEST_SHOWN_COUNT}+` : unread}
            </span>
          )}
        </button>
      </Tooltip>
      {position &&
        createPortal(
          <div
            ref={panelRef}
            id={panelId}
            role="dialog"
            aria-label={t("Notifications")}
            tabIndex={-1}
            className="z-[60] flex flex-col rounded-xl border border-[var(--border)] bg-[var(--popover)] p-1.5 text-[var(--popover-foreground)] shadow-lg outline-none"
            style={{
              position: "fixed",
              ...position,
              maxHeight: `calc(100dvh - ${position.top + PANEL_MARGIN_PX}px)`,
            }}
          >
            <div className="flex items-center justify-between gap-2 px-2 py-1">
              <h2 className="text-sm font-semibold">{t("Notifications")}</h2>
              <button
                type="button"
                disabled={busy || unread === 0}
                onClick={() => void mark(classroom.markAllNotificationsRead)}
                className={`rounded-md px-2 py-1 text-xs text-[var(--primary)] hover:bg-[var(--accent)] disabled:text-[var(--muted-foreground)] disabled:opacity-60 ${FOCUS_RING}`}
              >
                {t("Mark all read")}
              </button>
            </div>
            {(loadFailed || markFailed) && (
              <p role="alert" className="select-text px-2 py-1 text-sm text-[var(--destructive)]">
                {loadFailed
                  ? t("Could not load notifications. Close this panel and open it again.")
                  : t("Could not mark as read. Try again.")}
              </p>
            )}
            {!inbox && !loadFailed && (
              <p className="px-2 py-3 text-sm text-[var(--muted-foreground)]">{t("Loading...")}</p>
            )}
            {inbox?.items.length === 0 && (
              <p className="px-2 py-3 text-sm text-[var(--muted-foreground)]">
                {t("No notifications yet")}
              </p>
            )}
            <ul className="min-h-0 overflow-y-auto">
              {inbox?.items.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void openItem(item)}
                    className={`flex w-full items-start gap-2 rounded-md px-2 py-2 text-left hover:bg-[var(--accent)] ${FOCUS_RING}`}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block break-words text-[13px]">
                        {t(SENTENCES[item.kind], { class: item.class_name, quiz: item.quiz_title })}
                      </span>
                      <span className="block text-xs text-[var(--muted-foreground)]">
                        {formatRelativeTime(Date.parse(item.created_at) / 1000, i18n.language)}
                      </span>
                    </span>
                    {!item.read && (
                      <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[var(--primary)]">
                        <span className="sr-only">{t("Unread")}</span>
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          </div>,
          document.body,
        )}
    </>
  );
}
