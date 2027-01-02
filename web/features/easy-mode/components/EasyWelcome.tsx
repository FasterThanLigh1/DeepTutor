"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslation } from "react-i18next";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { setPendingPrompt } from "@/lib/pending-prompt";
import { navigateTask } from "@/lib/workspace-scope";
import { useCanAsk } from "../destinations";
import { useEasyMode } from "../EasyModeContext";
import { easyOutlineButton, easyPrimaryButton, easyQuietButton, easyTitle } from "../styles";
import { EasyStarterRows } from "./EasyStarterRows";
import { TextSizePicker } from "./TextSizePicker";

type Step = "text-size" | "first-question";

/** The first visit: choose a text size, then ask a first question. */
export function EasyWelcome() {
  const { t } = useTranslation();
  const router = useRouter();
  const { preference, update } = useEasyMode();
  const canAsk = useCanAsk();
  const [step, setStep] = useState<Step>("text-size");
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => headingRef.current?.focus(), [step]);

  const finish = () => void update({ intro: "done" });
  const goToChat = (prompt?: string) => {
    if (prompt) setPendingPrompt(prompt);
    navigateTask("/chat", router.push);
    finish();
  };

  return (
    <main className="flex h-dvh overflow-y-auto bg-[var(--background)] px-5 py-8">
      <div className="m-auto flex w-full max-w-[36rem] flex-col gap-6">
        <BrandLogo className="h-12 self-start" />
        {step === "text-size" ? (
          <>
            <div>
              {canAsk ? (
                <p className="text-[var(--muted-foreground)]">
                  {t("Step {{current}} of {{total}}", { current: 1, total: 2 })}
                </p>
              ) : null}
              <h1 ref={headingRef} tabIndex={-1} className={`${easyTitle} outline-none`}>
                {t("Which size is easiest to read?")}
              </h1>
            </div>
            <TextSizePicker
              value={preference.text_size}
              onChange={(text_size) => void update({ text_size })}
            />
            <div className="flex flex-wrap justify-between gap-2">
              {canAsk ? (
                <>
                  <button type="button" onClick={finish} className={easyQuietButton}>
                    {t("Skip")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setStep("first-question")}
                    className={easyPrimaryButton}
                  >
                    {t("Next")}
                  </button>
                </>
              ) : (
                <button type="button" onClick={finish} className={easyPrimaryButton}>
                  {t("Start")}
                </button>
              )}
            </div>
          </>
        ) : (
          <>
            <div>
              <p className="text-[var(--muted-foreground)]">
                {t("Step {{current}} of {{total}}", { current: 2, total: 2 })}
              </p>
              <h1 ref={headingRef} tabIndex={-1} className={`${easyTitle} outline-none`}>
                {t("Try your first question")}
              </h1>
            </div>
            <p>{t("Pick one, or write your own. There are no wrong questions.")}</p>
            <EasyStarterRows onPick={goToChat} />
            <div className="flex flex-wrap justify-between gap-2">
              <button type="button" onClick={() => setStep("text-size")} className={easyQuietButton}>
                {t("Back")}
              </button>
              <button type="button" onClick={() => goToChat()} className={easyOutlineButton}>
                {t("Write my own")}
              </button>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
