"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LibraryBig } from "lucide-react";
import { useTranslation } from "react-i18next";
import Tooltip from "@/shared/ui/Tooltip";

/** Classic sidebar entry; every account can use the library. */
export function LibraryLink({ collapsed = false }: { collapsed?: boolean }) {
  const pathname = usePathname() ?? "";
  const { t } = useTranslation();

  const tone = pathname.startsWith("/library")
    ? "bg-[var(--primary)]/10 text-[var(--primary)]"
    : "text-[var(--muted-foreground)] hover:bg-[var(--background)]/50 hover:text-[var(--foreground)]";
  const link = (
    <Link
      href="/library"
      aria-label={t("Shared Library")}
      className={`flex items-center gap-2.5 rounded-lg text-[13.5px] transition-colors ${tone} ${
        collapsed ? "p-2" : "w-full px-3 py-2"
      }`}
    >
      <LibraryBig size={16} strokeWidth={1.5} />
      {!collapsed && <span>{t("Shared Library")}</span>}
    </Link>
  );
  return collapsed ? (
    <Tooltip label={t("Shared Library")} side="right">
      {link}
    </Tooltip>
  ) : (
    link
  );
}
