import type { EpubFlow } from "./reading-display-preferences";

export type EpubPageTurnDirection = "previous" | "next";

export const EPUB_PAGE_TURN_MIN_DRAG_PX = 48;
export const EPUB_PAGE_TURN_HORIZONTAL_RATIO = 1.25;

const INTERACTIVE_SELECTOR = [
  "a",
  "button",
  "input",
  "textarea",
  "select",
  "video",
  "iframe",
  "svg",
  "pre",
  "[contenteditable='true']",
  "[data-reader-no-page-turn]",
].join(",");

export function allowsEpubPageTurn(target: EventTarget | null): boolean {
  const element = target as Element | null;
  if (!element || typeof element.closest !== "function") return false;
  return !element.closest(INTERACTIVE_SELECTOR);
}

/** Reader buttons that keep the arrow keys working when focused. */
export function isReaderControl(target: EventTarget | null): boolean {
  const element = target as Element | null;
  return Boolean(element?.closest?.("[data-epub-reader-controls]"));
}

/** Distance of one Up or Down press while scrolling, about three lines. */
export const EPUB_SCROLL_STEP_PX = 80;
/** Share of the visible height one screen moves, so a few lines stay in view. */
export const EPUB_SCREEN_SCROLL_RATIO = 0.9;

export type EpubKeyAction =
  | { type: "turn"; direction: EpubPageTurnDirection }
  | { type: "scroll"; unit: "step" | "screen"; sign: 1 | -1 };

/** What a key press does in the EPUB reader, or null to leave it alone. */
export function epubKeyAction(
  event: Pick<
    KeyboardEvent,
    "key" | "target" | "metaKey" | "ctrlKey" | "altKey" | "shiftKey"
  >,
  flow: EpubFlow,
): EpubKeyAction | null {
  if (event.metaKey || event.ctrlKey || event.altKey) return null;
  const onText = allowsEpubPageTurn(event.target);
  if (event.key === " ") {
    if (flow === "paged" || !onText) return null;
    return { type: "scroll", unit: "screen", sign: event.shiftKey ? -1 : 1 };
  }
  if (event.shiftKey || !(onText || isReaderControl(event.target))) return null;

  if (flow === "paged") {
    if (event.key === "ArrowLeft") return { type: "turn", direction: "previous" };
    if (event.key === "ArrowRight") return { type: "turn", direction: "next" };
    return null;
  }
  switch (event.key) {
    case "ArrowUp":
      return { type: "scroll", unit: "step", sign: -1 };
    case "ArrowDown":
      return { type: "scroll", unit: "step", sign: 1 };
    case "ArrowLeft":
    case "PageUp":
      return { type: "scroll", unit: "screen", sign: -1 };
    case "ArrowRight":
    case "PageDown":
      return { type: "scroll", unit: "screen", sign: 1 };
    default:
      return null;
  }
}

export function resolveEpubPageTurnSwipe(
  startX: number,
  startY: number,
  endX: number,
  endY: number,
): EpubPageTurnDirection | null {
  const dx = endX - startX;
  const dy = endY - startY;
  if (Math.abs(dx) < EPUB_PAGE_TURN_MIN_DRAG_PX) return null;
  if (Math.abs(dx) <= Math.abs(dy) * EPUB_PAGE_TURN_HORIZONTAL_RATIO)
    return null;
  return dx < 0 ? "next" : "previous";
}

export function directionForEpubLayout(
  direction: EpubPageTurnDirection,
  isRtl: boolean,
): EpubPageTurnDirection {
  if (!isRtl) return direction;
  return direction === "next" ? "previous" : "next";
}

export function hrefKey(href: string): string {
  const withoutFragment = (href || "").split("#", 1)[0];
  try {
    return decodeURIComponent(withoutFragment).replace(/^\.\//, "");
  } catch {
    return withoutFragment.replace(/^\.\//, "");
  }
}

export function locatorForEpubHref(
  href: string,
  refs: Array<{ locator: number; source_href: string }>,
): number {
  const wanted = hrefKey(href);
  const exact = refs.find((ref) => hrefKey(ref.source_href) === wanted);
  if (exact) return exact.locator;
  const suffix = refs.find(
    (ref) =>
      hrefKey(ref.source_href).endsWith(`/${wanted}`) ||
      wanted.endsWith(`/${hrefKey(ref.source_href)}`),
  );
  return suffix?.locator ?? 0;
}

export type EpubSpineSection = {
  linear: boolean;
  next: () => EpubSpineSection | undefined;
  prev: () => EpubSpineSection | undefined;
};

/**
 * Let readers leave pages the publisher keeps outside the reading order, often
 * the cover. epub.js gives those pages no neighbours, so page turns do nothing.
 */
export function connectNonLinearSections(sections: EpubSpineSection[]): void {
  sections.forEach((section, index) => {
    if (section.linear) return;
    const following = sections.slice(index + 1).find((item) => item.linear);
    const preceding = sections.slice(0, index).findLast((item) => item.linear);
    section.next = () => following;
    section.prev = () => preceding;
  });
}
