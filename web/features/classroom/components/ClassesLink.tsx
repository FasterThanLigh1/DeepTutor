"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { School } from "lucide-react";
import { useTranslation } from "react-i18next";
import { fetchAuthStatus } from "@/lib/auth";
import Tooltip from "@/shared/ui/Tooltip";

/** Sidebar entry; absent without multi-user login or a classroom role. */
export function ClassesLink({ collapsed = false }: { collapsed?: boolean }) {
  const pathname = usePathname() ?? "";
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let alive = true;
    void fetchAuthStatus().then((status) => {
      if (alive) {
        setVisible(
          Boolean(status?.enabled) &&
            ["admin", "teacher", "student"].includes(status?.role ?? ""),
        );
      }
    });
    return () => {
      alive = false;
    };
  }, []);

  if (!visible) return null;

  const tone = pathname.startsWith("/classes")
    ? "bg-[var(--primary)]/10 text-[var(--primary)]"
    : "text-[var(--muted-foreground)] hover:bg-[var(--background)]/50 hover:text-[var(--foreground)]";
  const link = (
    <Link
      href="/classes"
      aria-label={t("Classes")}
      className={`flex items-center gap-2.5 rounded-lg text-[13.5px] transition-colors ${tone} ${
        collapsed ? "p-2" : "w-full px-3 py-2"
      }`}
    >
      <School size={16} strokeWidth={1.5} />
      {!collapsed && <span>{t("Classes")}</span>}
    </Link>
  );
  return collapsed ? (
    <Tooltip label={t("Classes")} side="right">
      {link}
    </Tooltip>
  ) : (
    link
  );
}
