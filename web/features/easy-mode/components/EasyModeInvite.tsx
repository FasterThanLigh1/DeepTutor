"use client";

import { useTranslation } from "react-i18next";
import { useEasyMode } from "../EasyModeContext";
import { easyPrimaryButton, easyQuietButton } from "../styles";

/** Offered once to people who used the app before Easy mode existed. */
export function EasyModeInvite() {
  const { t } = useTranslation();
  const { preference, update } = useEasyMode();
  if (preference.intro !== "invite") return null;
  return (
    <section
      aria-label={t("Easy mode")}
      className="flex shrink-0 flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-[var(--border)] bg-[var(--muted)] px-4 py-2"
    >
      <p className="min-w-0 flex-1 basis-64">
        {t("Try Easy mode: bigger text and a shorter menu. You can switch back in Settings.")}
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => void update({ intro: "done" })}
          className={easyQuietButton}
        >
          {t("Not now")}
        </button>
        <button
          type="button"
          onClick={() => void update({ enabled: true, text_size: "large", intro: "done" })}
          className={easyPrimaryButton}
        >
          {t("Try Easy mode")}
        </button>
      </div>
    </section>
  );
}
