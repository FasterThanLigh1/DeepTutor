import { browserStorage } from "@/shared/storage";

/**
 * Easy mode: the simple view for people who are new to the app, and the text
 * size of the whole interface.
 *
 * The account owns both. This browser keeps a copy so `ThemeScript` can paint
 * the right view before React loads.
 */
export type TextSize = "normal" | "large" | "larger";
export type EasyModeIntro = "welcome" | "invite" | "done";

export interface EasyModePreference {
  enabled: boolean;
  text_size: TextSize;
  intro: EasyModeIntro;
}

export const DEFAULT_EASY_MODE: EasyModePreference = {
  enabled: false,
  text_size: "normal",
  intro: "done",
};

export const EASY_MODE_STORAGE_KEY = "deeptutor.easy-mode";
export const TEXT_SIZE_STORAGE_KEY = "deeptutor.text-size";
export const EASY_MODE_ATTRIBUTE = "data-easy-mode";
export const TEXT_SIZE_ATTRIBUTE = "data-text-size";

export const TEXT_SIZE_OPTIONS: readonly { value: TextSize; label: string; pixels: number }[] = [
  { value: "normal", label: "Normal", pixels: 16 },
  { value: "large", label: "Large", pixels: 18 },
  { value: "larger", label: "Extra large", pixels: 21 },
];

function isTextSize(value: unknown): value is TextSize {
  return TEXT_SIZE_OPTIONS.some((option) => option.value === value);
}

/** The view this browser showed last, used until the account's view arrives. */
export function readStoredEasyMode(): EasyModePreference {
  const textSize = browserStorage.readRaw("local", TEXT_SIZE_STORAGE_KEY);
  return {
    enabled: browserStorage.readRaw("local", EASY_MODE_STORAGE_KEY) === "on",
    text_size: isTextSize(textSize) ? textSize : DEFAULT_EASY_MODE.text_size,
    intro: DEFAULT_EASY_MODE.intro,
  };
}

/** Paint the view on `<html>` and remember it for the next page load. */
export function paintEasyMode(preference: EasyModePreference): void {
  const view = preference.enabled ? "on" : "off";
  document.documentElement.setAttribute(EASY_MODE_ATTRIBUTE, view);
  document.documentElement.setAttribute(TEXT_SIZE_ATTRIBUTE, preference.text_size);
  browserStorage.writeRaw("local", EASY_MODE_STORAGE_KEY, view);
  browserStorage.writeRaw("local", TEXT_SIZE_STORAGE_KEY, preference.text_size);
}
