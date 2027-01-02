"use client";

import { useTranslation } from "react-i18next";
import { easyColumn, easyPage, easyTitle } from "../styles";
import { EasyStarterRows } from "./EasyStarterRows";

/** The chat before the first question. */
export function EasyChatHome({ onPick }: { onPick: (prompt: string) => void }) {
  const { t } = useTranslation();
  return (
    <div className={`${easyPage} min-h-0 w-full flex-1`}>
      <div className={easyColumn}>
        <h1 className={easyTitle}>{t("What would you like to learn today?")}</h1>
        <EasyStarterRows onPick={onPick} />
      </div>
    </div>
  );
}
