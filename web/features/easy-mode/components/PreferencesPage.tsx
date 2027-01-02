"use client";

import Link from "next/link";
import { ChevronRight, SlidersHorizontal } from "lucide-react";
import { useTranslation } from "react-i18next";
import { easyColumn, easyPage, easyRow, easyRows, easyTitle } from "../styles";
import { EasyModeControls } from "./EasyModeControls";

/** The short settings page of Easy mode. */
export function PreferencesPage() {
  const { t } = useTranslation();
  return (
    <div className={easyPage}>
      <div className={easyColumn}>
        <h1 className={easyTitle}>{t("Settings")}</h1>
        <EasyModeControls />
        <div className={easyRows}>
          <Link href="/settings/general" className={easyRow}>
            <SlidersHorizontal aria-hidden />
            <span className="flex-1">{t("Language and all other settings")}</span>
            <ChevronRight aria-hidden />
          </Link>
        </div>
      </div>
    </div>
  );
}
