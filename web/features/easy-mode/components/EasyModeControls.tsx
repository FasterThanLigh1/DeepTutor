"use client";

import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import type { EasyModePreference } from "@/lib/easy-mode";
import { useEasyMode } from "../EasyModeContext";
import { TextSizePicker } from "./TextSizePicker";

/** Easy mode on or off, and the text size. Each choice is saved at once. */
export function EasyModeControls() {
  const { t } = useTranslation();
  const { preference, update } = useEasyMode();
  const [saveFailed, setSaveFailed] = useState(false);
  const titleId = useId();
  const descriptionId = useId();

  const change = async (changes: Partial<EasyModePreference>) => {
    setSaveFailed(false);
    setSaveFailed(!(await update(changes)));
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 id={titleId} className="text-[1.1rem] font-semibold">
            {t("Easy mode")}
          </h2>
          <p id={descriptionId} className="text-[var(--muted-foreground)]">
            {t(
              "Shows only what you need to start learning. Turn it off to see every tool. Nothing is deleted.",
            )}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={preference.enabled}
          aria-labelledby={titleId}
          aria-describedby={descriptionId}
          onClick={() => void change({ enabled: !preference.enabled })}
          className="group relative h-[34px] w-[60px] shrink-0 rounded-full bg-[var(--control-border)] transition-colors aria-checked:bg-[var(--primary)]"
        >
          <span className="absolute left-1 top-1 size-[26px] rounded-full bg-white transition-transform group-aria-checked:translate-x-[26px]" />
        </button>
      </div>
      <h2 className="text-[1.1rem] font-semibold">{t("Text size")}</h2>
      <TextSizePicker
        value={preference.text_size}
        onChange={(text_size) => void change({ text_size })}
      />
      {saveFailed ? (
        <p role="alert" className="text-[var(--destructive)]">
          {t("Your change was not saved. Check your internet connection and try again.")}
        </p>
      ) : null}
    </div>
  );
}
