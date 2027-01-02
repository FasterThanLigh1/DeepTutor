"use client";

import { useTranslation } from "react-i18next";
import { easyOutlineButton } from "../styles";

/** Follow-up questions, for people who do not yet know what to ask next. */
export function EasyAnswerActions({ onAsk }: { onAsk: (question: string) => void }) {
  const { t } = useTranslation();
  return (
    <div className="mt-3 flex flex-wrap gap-2.5">
      <button
        type="button"
        className={easyOutlineButton}
        onClick={() => onAsk(t("Explain that again more simply, in everyday words."))}
      >
        {t("Explain more simply")}
      </button>
      <button
        type="button"
        className={easyOutlineButton}
        onClick={() => onAsk(t("Show me an example from everyday life."))}
      >
        {t("Show an example")}
      </button>
    </div>
  );
}
