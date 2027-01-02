"use client";

import { useId } from "react";
import { Check } from "lucide-react";
import { useTranslation } from "react-i18next";
import { TEXT_SIZE_OPTIONS, type TextSize } from "@/lib/easy-mode";

interface TextSizePickerProps {
  value: TextSize;
  onChange: (size: TextSize) => void;
}

export function TextSizePicker({ value, onChange }: TextSizePickerProps) {
  const { t } = useTranslation();
  const groupName = useId();
  return (
    <fieldset className="grid gap-2.5">
      <legend className="sr-only">{t("Text size")}</legend>
      {TEXT_SIZE_OPTIONS.map((option) => (
        <label
          key={option.value}
          className="flex min-h-[60px] cursor-pointer items-center gap-4 rounded-xl border-[1.5px] border-[var(--control-border)] px-4 py-2.5 has-[:checked]:border-[var(--primary)] has-[:checked]:bg-[var(--muted)] has-[:focus-visible]:outline has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--ring)]"
        >
          <input
            type="radio"
            name={groupName}
            value={option.value}
            checked={value === option.value}
            onChange={() => onChange(option.value)}
            className="peer sr-only"
          />
          {/* Each choice is drawn at its own fixed size, whatever size is active. */}
          <span className="flex-1" style={{ fontSize: option.pixels }}>
            {t(option.label)}
          </span>
          <Check
            aria-hidden
            className="invisible size-[1.3rem] text-[var(--primary)] peer-checked:visible"
          />
        </label>
      ))}
    </fieldset>
  );
}
