"use client";

import { useTranslation } from "react-i18next";
import { EASY_STARTERS } from "../starters";
import { easyRow, easyRows } from "../styles";

/** Ways to begin. Picking one writes it in the question box; the learner sends it. */
export function EasyStarterRows({ onPick }: { onPick: (prompt: string) => void }) {
  const { t } = useTranslation();
  return (
    <div className={easyRows}>
      {EASY_STARTERS.map(({ icon: Icon, label, prompt }) => (
        <button key={label} type="button" onClick={() => onPick(t(prompt))} className={easyRow}>
          <Icon aria-hidden />
          <span>{t(label)}</span>
        </button>
      ))}
    </div>
  );
}
