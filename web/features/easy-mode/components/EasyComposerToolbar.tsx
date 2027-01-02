"use client";

import { Paperclip } from "lucide-react";
import { useTranslation } from "react-i18next";
import { easyOutlineButton, easyPrimaryButton, easyQuietButton } from "../styles";

interface EasyComposerToolbarProps {
  onAddFile: () => void;
  onSend: () => void;
  onStop: () => void;
  answering: boolean;
  canSend: boolean;
}

/** The question box's buttons, in words: add a file, and send or stop. */
export function EasyComposerToolbar({
  onAddFile,
  onSend,
  onStop,
  answering,
  canSend,
}: EasyComposerToolbarProps) {
  const { t } = useTranslation();
  return (
    <div className="flex items-center justify-between gap-2 px-2 pb-2">
      <button type="button" onClick={onAddFile} className={`${easyQuietButton} !px-2.5 text-left`}>
        <Paperclip aria-hidden className="size-[1.3rem] shrink-0" />
        {t("Add a photo or file")}
      </button>
      <div className="flex shrink-0 gap-2">
        {answering ? (
          <button type="button" onClick={onStop} className={easyOutlineButton}>
            {t("Stop")}
          </button>
        ) : null}
        {!answering || canSend ? (
          <button
            type="button"
            onClick={onSend}
            disabled={!canSend}
            className={easyPrimaryButton}
          >
            {t("Send")}
          </button>
        ) : null}
      </div>
    </div>
  );
}
