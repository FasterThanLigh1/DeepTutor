"use client";

import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { apiFetch } from "@/lib/api";
import {
  getReadingPosition,
  renderMaterialUrl,
  saveReadingPosition,
  type AnnotationItem,
  type UnitReference,
} from "@/lib/reading-api";
import { removeContainerTooltips } from "@/lib/epub-content";
import {
  allowsEpubPageTurn,
  connectNonLinearSections,
  directionForEpubLayout,
  epubKeyAction,
  EPUB_SCREEN_SCROLL_RATIO,
  EPUB_SCROLL_STEP_PX,
  isReaderControl,
  locatorForEpubHref,
  resolveEpubPageTurnSwipe,
  type EpubPageTurnDirection,
  type EpubSpineSection,
} from "@/lib/epub-page-turn";
import {
  epubTargetCfi,
  epubTargetOffset,
  holdEpubPlace,
  type EpubSectionContents,
} from "@/lib/epub-scroll";
import { extractEpubHeadings, type ReaderHeading } from "@/lib/reading-outline";
import {
  loadReaderDisplayPreferences,
  saveReaderDisplayPreferences,
  type ReaderDisplayPreferences,
} from "@/lib/reading-display-preferences";
import { cleanQuote } from "@/lib/reading-selection";
import type { JumpRequest, SelectionPayload } from "./PdfDocumentView";
import { ReaderDisplayControls } from "./ReaderDisplayControls";
import dynamic from "next/dynamic";

import { collectLightboxImages } from "@/lib/reading-images";
import type { LightboxImage } from "./ReaderImageLightbox";

const ReaderImageLightbox = dynamic(
  () => import("./ReaderImageLightbox").then((module) => module.ReaderImageLightbox),
  { ssr: false },
);

type EpubLocation = {
  start?: { cfi?: string; href?: string; percentage?: number };
  atEnd?: boolean;
};

type EpubContents = {
  document?: Document;
  window?: Window;
};

type EpubAnnotationLayer = {
  highlight: (
    cfi: string,
    data?: Record<string, string>,
    callback?: () => void,
    className?: string,
    styles?: Record<string, string>,
  ) => void;
  remove: (cfi: string, type?: string) => void;
};

type EpubRendition = {
  display: (target?: string) => Promise<unknown>;
  currentLocation: () => EpubLocation | undefined;
  next: () => Promise<unknown>;
  prev: () => Promise<unknown>;
  resize: (width: number, height: number) => void;
  spread: (mode: "none" | "auto") => void;
  getContents: () => EpubSectionContents[];
  destroy: () => void;
  on: (event: string, callback: (...args: unknown[]) => void) => void;
  off: (event: string, callback: (...args: unknown[]) => void) => void;
  annotations: EpubAnnotationLayer;
  hooks: {
    content: {
      register: (callback: (contents: EpubContents) => void) => void;
    };
  };
  themes: {
    registerCss: (name: string, css: string) => void;
    select: (name: string) => void;
    fontSize: (size: string) => void;
    override: (name: string, value: string, priority?: boolean) => void;
  };
};

type EpubSection = {
  index?: number;
  href?: string;
  load: (loader: (path: string) => Promise<unknown>) => Promise<unknown>;
  find: (query: string) => Array<{ cfi: string }>;
};

type EpubBook = {
  open: (input: ArrayBuffer) => Promise<unknown>;
  ready: Promise<unknown>;
  package?: { metadata?: { direction?: string } };
  load: (path: string) => Promise<unknown>;
  spine: {
    get: (target: string | number) => EpubSection | undefined;
    spineItems: EpubSpineSection[];
  };
  locations?: {
    percentageFromCfi?: (cfi: string) => number | null;
    generate?: (characters: number) => Promise<unknown>;
  };
  renderTo: (
    element: Element,
    options: Record<string, unknown>,
  ) => EpubRendition;
  destroy: () => void;
};

const HIGHLIGHT_COLORS: Record<string, string> = {
  yellow: "rgba(250, 220, 90, 0.55)",
  green: "rgba(140, 219, 148, 0.55)",
  blue: "rgba(122, 192, 250, 0.55)",
  pink: "rgba(250, 161, 199, 0.55)",
  purple: "rgba(199, 174, 250, 0.55)",
};

/** Reader input that takes over from an automatic scroll. */
const READER_MOVE_EVENTS = ["wheel", "touchstart", "pointerdown"] as const;

const IMAGE_MAX_HEIGHT_RATIO = 0.85;

function applyEpubDisplayPreferences(
  rendition: EpubRendition,
  preferences: ReaderDisplayPreferences,
  viewportHeight: number,
) {
  const fontFamily = preferences.serif
    ? "ui-serif, Georgia, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', serif"
    : "ui-sans-serif, system-ui, -apple-system, 'PingFang SC', sans-serif";
  const paper =
    preferences.readerTheme === "sepia"
      ? { background: "#f4ecd8", color: "#473c2c" }
      : preferences.readerTheme === "night"
        ? { background: "#16181d", color: "#e8e5df" }
        : null;
  const scrolled = preferences.epubFlow === "scrolled";
  // While scrolling, a section is as tall as its text, so `vh` would size its
  // pictures from the chapter instead of from the screen.
  const imageMaxHeight = scrolled
    ? `${Math.round(viewportHeight * IMAGE_MAX_HEIGHT_RATIO)}px`
    : `${IMAGE_MAX_HEIGHT_RATIO * 100}vh`;
  const scrolledColumn = scrolled
    ? `body { max-width: calc(${preferences.lineWidth}ch + 4rem) !important; margin: 0 auto !important; }`
    : "";

  // The theme stylesheet is replaced on each preference change. EPUB
  // publishers often set font and ink directly on paragraphs or spans; a
  // body-only epub.js override cannot beat those declarations (#1447).
  rendition.themes.registerCss(
    "deeptutor",
    `body { font-family: ${fontFamily} !important; font-size: ${preferences.fontSize}px !important; ${paper ? `background-color: ${paper.background} !important; color: ${paper.color} !important;` : ""} }
     body :is(p, span, div, li, blockquote) { font-family: ${fontFamily} !important; font-size: inherit !important; ${paper ? `color: ${paper.color} !important;` : ""} }
     body :is(h1, h2, h3, h4, h5, h6) { font-family: ${fontFamily} !important; ${paper ? `color: ${paper.color} !important;` : ""} }
     body * { vertical-align: baseline; }
     img { max-width: 100% !important; max-height: ${imageMaxHeight} !important; height: auto !important; object-fit: contain !important; }
     ${scrolledColumn}`,
  );
  rendition.themes.select("deeptutor");
  rendition.themes.fontSize(`${preferences.fontSize}px`);
  // epub.js sets column-width but leaves column-count automatic. A wide pane
  // can fit a third visible column after the sidebar collapses (#1447).
  rendition.themes.override(
    "column-count",
    scrolled ? "auto" : preferences.spreadMode === "none" ? "1" : "2",
    true,
  );
}

export interface EpubDocumentViewProps {
  materialId: string;
  unitCount: number;
  unitRefs: UnitReference[];
  annotations: AnnotationItem[];
  jump: JumpRequest | null;
  highlightedAnnotationId?: string | null;
  onSelection: (payload: SelectionPayload | null) => void;
  onAnnotationClick?: (annotation: AnnotationItem) => void;
  onVisibleLocatorChange?: (locator: number) => void;
  onProgressChange?: (percentage: number | null) => void;
  onHeadingsChange?: (headings: ReaderHeading[]) => void;
  headingJump?: {
    id: string;
    nonce: number;
    locator?: number;
    sourceHref?: string;
  } | null;
  onError?: (message: string) => void;
}

/** Source-faithful EPUB renderer, paginated or scrolling, aligned to server locators. */
export function EpubDocumentView({
  materialId,
  unitCount,
  unitRefs,
  annotations,
  jump,
  highlightedAnnotationId,
  onSelection,
  onAnnotationClick,
  onVisibleLocatorChange,
  onProgressChange,
  onHeadingsChange,
  headingJump,
  onError,
}: EpubDocumentViewProps) {
  const { t } = useTranslation();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const hostRef = useRef<HTMLDivElement | null>(null);
  const bookRef = useRef<EpubBook | null>(null);
  const renditionRef = useRef<EpubRendition | null>(null);
  const isRtlRef = useRef(false);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const renderedAnchorsRef = useRef<string[]>([]);
  const refsRef = useRef(unitRefs);
  const annotationClickRef = useRef(onAnnotationClick);
  const visibleChangeRef = useRef(onVisibleLocatorChange);
  const progressChangeRef = useRef(onProgressChange);
  const headingsChangeRef = useRef(onHeadingsChange);
  const headingsByLocatorRef = useRef<Map<number, ReaderHeading[]>>(new Map());
  const errorRef = useRef(onError);
  const locatorRef = useRef(1);
  // Where the reader is now, so changing the flow rebuilds the book in place.
  const placeRef = useRef({ materialId, cfi: "" });
  const releaseHoldRef = useRef<(() => void) | null>(null);
  const readerMovedRef = useRef(false);
  const handledHeadingJumpRef = useRef<number | null>(null);
  const [preferences, setPreferences] = useState<ReaderDisplayPreferences>(
    loadReaderDisplayPreferences,
  );
  const flow = preferences.epubFlow;
  const preferencesRef = useRef(preferences);
  const activeSpreadRef = useRef(preferences.spreadMode);
  const relayoutTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const relayoutAnchorRef = useRef<string | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [lightbox, setLightbox] = useState<{
    images: LightboxImage[];
    index: number;
  } | null>(null);
  // The click listener lives on the iframe's document and is installed once per
  // section, so it reaches the current handler through a ref.
  const imageClickRef = useRef<
    ((images: LightboxImage[], index: number) => void) | null
  >(null);

  useEffect(() => {
    imageClickRef.current = (images, index) => setLightbox({ images, index });
  });

  const updatePreferences = useCallback(
    (next: Partial<ReaderDisplayPreferences>) => {
      const merged = { ...preferencesRef.current, ...next };
      preferencesRef.current = merged;
      setPreferences(merged);
      saveReaderDisplayPreferences(merged);
    },
    [],
  );

  /** Remember where the reader is, and save it for the next visit. */
  const rememberPlace = useCallback(
    (cfi: string, locator: number, percentage: number | null) => {
      if (cfi) placeRef.current = { materialId, cfi };
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(() => {
        void saveReadingPosition(materialId, {
          locator,
          source_anchor: cfi,
          ...(percentage === null ? {} : { percentage }),
        }).catch(() => {
          // Reading must continue when a background progress write fails.
        });
      }, 350);
    },
    [materialId],
  );

  const releaseHold = useCallback(() => releaseHoldRef.current?.(), []);

  const onReaderMove = useCallback(() => {
    readerMovedRef.current = true;
    releaseHoldRef.current?.();
  }, []);

  /** Open a place and keep it there until the text around it has settled. */
  const showPlace = useCallback(
    async (target?: string) => {
      const rendition = renditionRef.current;
      if (!rendition) return;
      releaseHoldRef.current?.();
      readerMovedRef.current = false;
      const targetContents = () => {
        const index = target && bookRef.current?.spine.get(target)?.index;
        return renditionRef.current
          ?.getContents()
          .find((item) => item.sectionIndex === index);
      };
      releaseHoldRef.current = holdEpubPlace(
        () => {
          const scroller =
            hostRef.current?.querySelector<HTMLElement>(".epub-container");
          if (flow !== "scrolled" || !target || !scroller) return null;
          const offset = epubTargetOffset(scroller, targetContents(), target);
          return offset === null ? null : { scroller, offset };
        },
        () => {
          releaseHoldRef.current = null;
          // epub.js may have unloaded a chapter while it was being moved back
          // into view. A scroll event makes it load what is on screen.
          hostRef.current
            ?.querySelector(".epub-container")
            ?.dispatchEvent(new Event("scroll"));
          if (!target || target.startsWith("epubcfi(")) return;
          const contents = targetContents();
          const cfi = epubTargetCfi(contents, target);
          if (!contents || !cfi) return;
          const percentage =
            bookRef.current?.locations?.percentageFromCfi?.(cfi) ?? null;
          rememberPlace(cfi, contents.sectionIndex + 1, percentage);
        },
      );
      await rendition.display(target);
    },
    [flow, rememberPlace],
  );

  const showPlaceRef = useRef(showPlace);
  useEffect(() => {
    showPlaceRef.current = showPlace;
  }, [showPlace]);

  const scheduleRelayout = useCallback((anchor?: string) => {
    if (anchor) relayoutAnchorRef.current = anchor;
    if (relayoutTimerRef.current) clearTimeout(relayoutTimerRef.current);
    relayoutTimerRef.current = setTimeout(() => {
      relayoutTimerRef.current = null;
      const rendition = renditionRef.current;
      const host = hostRef.current;
      if (!rendition || !host) return;
      const bounds = host.getBoundingClientRect();
      const width = Math.round(bounds.width);
      const height = Math.round(bounds.height);
      if (!width || !height) return;
      const cfi =
        relayoutAnchorRef.current ||
        // The new width has already moved the visible text, so prefer the
        // place remembered from before.
        placeRef.current.cfi ||
        rendition.currentLocation()?.start?.cfi;
      relayoutAnchorRef.current = undefined;
      rendition.resize(width, height);
      if (cfi) {
        void showPlace(cfi).catch(() => {
          // A stale publisher CFI must not break the current reading page.
        });
      }
    }, 100);
  }, [showPlace]);

  useEffect(() => {
    refsRef.current = unitRefs;
  }, [unitRefs]);
  useEffect(() => {
    annotationClickRef.current = onAnnotationClick;
  }, [onAnnotationClick]);
  useEffect(() => {
    progressChangeRef.current = onProgressChange;
  }, [onProgressChange]);

  useEffect(() => {
    visibleChangeRef.current = onVisibleLocatorChange;
  }, [onVisibleLocatorChange]);
  useEffect(() => {
    headingsChangeRef.current = onHeadingsChange;
  }, [onHeadingsChange]);
  useEffect(() => {
    headingsByLocatorRef.current.clear();
    headingsChangeRef.current?.([]);
  }, [materialId]);
  useEffect(() => {
    errorRef.current = onError;
  }, [onError]);

  const turnPage = useCallback((direction: EpubPageTurnDirection) => {
    const rendition = renditionRef.current;
    if (!rendition) return;
    onReaderMove();
    const physical = directionForEpubLayout(direction, isRtlRef.current);
    void (physical === "next" ? rendition.next() : rendition.prev());
  }, [onReaderMove]);

  const handleKey = useCallback(
    (event: KeyboardEvent) => {
      const action = epubKeyAction(event, flow);
      if (!action) return;
      onReaderMove();
      event.preventDefault();
      if (action.type === "turn") {
        turnPage(action.direction);
        return;
      }
      const scroller =
        hostRef.current?.querySelector<HTMLElement>(".epub-container");
      if (!scroller) return;
      const distance =
        action.unit === "step"
          ? EPUB_SCROLL_STEP_PX
          : scroller.clientHeight * EPUB_SCREEN_SCROLL_RATIO;
      scroller.scrollTop += action.sign * distance;
    },
    [flow, onReaderMove, turnPage],
  );

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let cancelled = false;
    let rendition: EpubRendition | null = null;
    let book: EpubBook | null = null;

    const onRelocated = (raw: unknown) => {
      if (cancelled) return;
      const location = raw as EpubLocation;
      const href = location.start?.href ?? "";
      const nextLocator = locatorForEpubHref(href, refsRef.current) || 1;
      const cfi = location.start?.cfi ?? "";
      const observed = location.atEnd ? 1
        : book?.locations?.percentageFromCfi?.(cfi) ?? location.start?.percentage;
      const percentage = typeof observed === "number" && Number.isFinite(observed)
        ? Math.min(1, Math.max(0, observed)) : null;
      // A spine entry is a chapter, not a fraction of the whole text (#1673).
      // Until CFI locations are ready, publish uncertainty instead of 100%.
      progressChangeRef.current?.(percentage);
      locatorRef.current = nextLocator;
      visibleChangeRef.current?.(nextLocator);
      headingsChangeRef.current?.(
        headingsByLocatorRef.current.get(nextLocator) ?? [],
      );
      // Only a place the reader moved to replaces the remembered one.
      if (!readerMovedRef.current) return;
      rememberPlace(cfi, nextLocator, percentage);
    };

    const onSelected = (rawCfi: unknown, rawContents: unknown) => {
      const cfi = String(rawCfi || "");
      const contents = rawContents as EpubContents;
      const selection = contents.window?.getSelection?.();
      const quote = cleanQuote(selection?.toString() ?? "");
      if (!quote || !cfi) return;
      const rect = selection?.rangeCount
        ? selection.getRangeAt(0).getBoundingClientRect()
        : null;
      onSelection({
        locator:
          locatorForEpubHref(
            (contents.document?.location?.pathname ?? "").replace(/^\//, ""),
            refsRef.current,
          ) || locatorRef.current,
        quote,
        rects: [],
        sourceAnchor: cfi,
        anchor: rect
          ? { x: rect.left + rect.width / 2, y: rect.top }
          : { x: 0, y: 0 },
      });
    };

    const installContentSafety = (rawContents: unknown) => {
      const contents = rawContents as EpubContents;
      const doc = contents.document;
      if (!doc?.body || doc.body.dataset.dtReaderReady === "true") return;
      doc.body.dataset.dtReaderReady = "true";
      removeContainerTooltips(doc);
      const href = (doc.location?.pathname ?? "").replace(/^\//, "");
      const locator =
        locatorForEpubHref(href, refsRef.current) || locatorRef.current;
      const sourceHref = bookRef.current?.spine.get(locator - 1)?.href || href;
      const headingElements = Array.from(
        doc.querySelectorAll<HTMLElement>("h1,h2,h3,h4,h5,h6"),
      ).filter((element) => (element.textContent ?? "").trim());
      const headings = extractEpubHeadings(
        headingElements,
        locator,
        sourceHref,
      );
      headingElements.forEach((element, index) => {
        element.id = headings[index].id;
      });
      headingsByLocatorRef.current.set(locator, headings);
      if (locator === locatorRef.current) headingsChangeRef.current?.(headings);
      // Not the rendition's keydown: epub.js listens passively, so the browser
      // would scroll as well.
      doc.addEventListener("keydown", handleKey);
      for (const type of READER_MOVE_EVENTS) {
        doc.addEventListener(type, onReaderMove, { passive: true });
      }
      let gesture: { x: number; y: number } | null = null;
      doc.addEventListener(
        "touchstart",
        (event) => {
          gesture = null;
          if (event.touches.length !== 1) return;
          const touch = event.touches[0];
          if (!allowsEpubPageTurn(touch.target)) return;
          gesture = { x: touch.clientX, y: touch.clientY };
        },
        { passive: true },
      );
      doc.addEventListener(
        "touchend",
        (event) => {
          if (flow === "scrolled") return;
          if (!gesture || event.changedTouches.length !== 1) return;
          const start = gesture;
          gesture = null;
          if ((doc.getSelection?.()?.toString() ?? "").trim()) return;
          const touch = event.changedTouches[0];
          const direction = resolveEpubPageTurnSwipe(
            start.x,
            start.y,
            touch.clientX,
            touch.clientY,
          );
          if (!direction) return;
          event.preventDefault();
          turnPage(direction);
        },
        { passive: false },
      );
      doc.addEventListener("click", (event) => {
        const anchor = (event.target as Element | null)?.closest?.("a[href]");
        const href = anchor?.getAttribute("href") ?? "";
        if (!/^https?:\/\//i.test(href)) return;
        event.preventDefault();
        window.open(href, "_blank", "noopener,noreferrer");
      });
      // The injected stylesheet keeps pictures inside the column, which is right
      // for reading and useless for reading a diagram's labels. Hand the picture
      // to the lightbox, which draws it outside the iframe at its own size.
      doc.addEventListener("click", (event) => {
        if ((doc.getSelection?.()?.toString() ?? "").trim()) return;
        const image = (event.target as Element | null)?.closest?.(
          "img",
        ) as HTMLImageElement | null;
        if (!image || image.closest("a[href]")) return;
        // A picture that never resolved has no source to draw full-screen;
        // opening the viewer for it showed a blank overlay. The text reader
        // guards the same way, so both paths behave alike.
        const src = image.currentSrc || image.getAttribute("src") || "";
        if (!src) return;
        event.preventDefault();
        // Every picture in this section, in reading order. Built from the
        // iframe's own DOM, so a blob URL stays valid exactly as long as the
        // section that owns it — stepping only ever shows pictures from this
        // chapter, which is the scope the section itself defines. Shared with the
        // text reader: the index comes from the clicked node, not its `src`.
        const { images, index } = collectLightboxImages(doc, image);
        imageClickRef.current?.(images, index);
      });
    };

    void (async () => {
      try {
        setLoading(true);
        setLoadError("");
        const [module, response, position] = await Promise.all([
          import("epubjs"),
          apiFetch(renderMaterialUrl(materialId), { cache: "no-store" }),
          getReadingPosition(materialId).catch(() => null),
        ]);
        if (!response.ok) throw new Error(t("Could not load this section."));
        const bytes = await response.arrayBuffer();
        if (cancelled) return;
        const createBook = module.default as unknown as (
          input?: ArrayBuffer,
        ) => EpubBook;
        // Calling epubjs with bytes in its constructor swallows open errors and
        // leaves `ready` pending forever. Open explicitly so damaged packages
        // reach the reader's error state instead of an endless skeleton.
        book = createBook();
        bookRef.current = book;
        await book.open(bytes);
        await book.ready;
        if (cancelled) return;
        connectNonLinearSections(book.spine.spineItems);
        isRtlRef.current = book.package?.metadata?.direction === "rtl";
        rendition = book.renderTo(host, {
          width: "100%",
          height: "100%",
          ...(flow === "scrolled"
            ? { manager: "continuous", flow: "scrolled", spread: "none" }
            : {
                flow: "paginated",
                spread: preferencesRef.current.spreadMode,
              }),
          allowScriptedContent: false,
        });
        renditionRef.current = rendition;
        activeSpreadRef.current = preferencesRef.current.spreadMode;
        applyEpubDisplayPreferences(
          rendition,
          preferencesRef.current,
          host.clientHeight,
        );
        rendition.on("relocated", onRelocated);
        rendition.on("selected", onSelected);
        rendition.hooks.content.register(installContentSafety);
        const fallbackHref =
          book.spine.get((position?.locator ?? 1) - 1)?.href ??
          refsRef.current.find(
            (ref) => ref.locator === (position?.locator ?? 1),
          )?.source_href;
        try {
          const resumeCfi =
            placeRef.current.materialId === materialId
              ? placeRef.current.cfi
              : "";
          const savedCfi = resumeCfi || position?.source_anchor || "";
          placeRef.current = { materialId, cfi: savedCfi };
          await showPlace(
            savedCfi ||
              fallbackHref ||
              undefined,
          );
        } catch {
          placeRef.current = { materialId, cfi: "" };
          await showPlace(
            fallbackHref ??
              book.spine.get(0)?.href ??
              refsRef.current[0]?.source_href,
          );
        }
        if (cancelled) return;
        setLoading(false);
        void book.locations?.generate?.(1600).then(() => {
          if (cancelled || !rendition) return;
          const location = rendition.currentLocation();
          if (location) onRelocated(location);
        }).catch(() => {
          // CFI navigation still works when progress cannot be calculated.
        });
      } catch (error) {
        if (cancelled) return;
        const message =
          error instanceof Error
            ? error.message
            : t("Could not load this section.");
        setLoadError(message);
        errorRef.current?.(message);
        setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
      releaseHold();
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      if (relayoutTimerRef.current) clearTimeout(relayoutTimerRef.current);
      relayoutTimerRef.current = null;
      relayoutAnchorRef.current = undefined;
      if (rendition) {
        rendition.off("relocated", onRelocated);
        rendition.off("selected", onSelected);
        rendition.destroy();
      }
      book?.destroy();
      renditionRef.current = null;
      bookRef.current = null;
      host.replaceChildren();
    };
  }, [materialId, unitCount, onSelection, t, turnPage, handleKey, flow, showPlace, releaseHold, rememberPlace, onReaderMove]);

  useEffect(() => {
    const rendition = renditionRef.current;
    if (!rendition || loading) return;
    applyEpubDisplayPreferences(
      rendition,
      preferences,
      hostRef.current?.clientHeight ?? 0,
    );
    let anchor: string | undefined;
    if (activeSpreadRef.current !== preferences.spreadMode) {
      // Keep the current CFI before epub.js replaces its page geometry.
      anchor = rendition.currentLocation()?.start?.cfi;
      rendition.spread(preferences.spreadMode);
      activeSpreadRef.current = preferences.spreadMode;
    }
    scheduleRelayout(anchor);
  }, [loading, preferences, scheduleRelayout]);

  useEffect(() => {
    const host = hostRef.current;
    if (loading || !host || !renditionRef.current) return;
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => scheduleRelayout());
    observer.observe(host);
    return () => observer.disconnect();
  }, [loading, scheduleRelayout]);

  useEffect(() => {
    if (!headingJump || !renditionRef.current || !bookRef.current) return;
    if (handledHeadingJumpRef.current === headingJump.nonce) return;
    const section = bookRef.current.spine.get(
      (headingJump.locator ?? locatorRef.current) - 1,
    );
    const sourceHref = section?.href || headingJump.sourceHref;
    if (!sourceHref) return;
    handledHeadingJumpRef.current = headingJump.nonce;
    placeRef.current = { ...placeRef.current, cfi: "" };
    void showPlace(`${sourceHref}#${headingJump.id}`).catch(() => {
      // A damaged publisher anchor leaves the reader on the current page.
    });
  }, [headingJump, loading, showPlace]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    for (const type of READER_MOVE_EVENTS) {
      host.addEventListener(type, onReaderMove, { passive: true });
    }
    return () => {
      for (const type of READER_MOVE_EVENTS) {
        host.removeEventListener(type, onReaderMove);
      }
    };
  }, [onReaderMove]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as Node | null;
      const elsewhere =
        target !== document.body &&
        !rootRef.current?.contains(target) &&
        !isReaderControl(target);
      // Up, Down and Space belong to whatever other pane has the focus.
      if (event.defaultPrevented || (flow === "scrolled" && elsewhere)) return;
      handleKey(event);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [flow, handleKey]);

  useEffect(() => {
    const rendition = renditionRef.current;
    const book = bookRef.current;
    if (loading || !rendition || !book) return;
    let cancelled = false;
    for (const anchor of renderedAnchorsRef.current) {
      rendition.annotations.remove(anchor, "highlight");
    }
    renderedAnchorsRef.current = [];
    void (async () => {
      for (const annotation of annotations) {
        let anchor = annotation.source_anchor;
        if (!anchor && annotation.quote) {
          const section = book.spine.get(annotation.locator - 1);
          if (section) {
            try {
              await section.load(book.load.bind(book));
              const matches = section.find(annotation.quote);
              if (matches.length === 1) anchor = matches[0].cfi;
            } catch {
              // An ambiguous legacy quote stays in the list without fake ink.
            }
          }
        }
        if (!anchor || cancelled) continue;
        renderedAnchorsRef.current.push(anchor);
        rendition.annotations.highlight(
          anchor,
          { annotationId: annotation.annotation_id },
          () => annotationClickRef.current?.(annotation),
          `dt-epub-annotation-${annotation.annotation_id}`,
          {
            fill: HIGHLIGHT_COLORS[annotation.color] ?? HIGHLIGHT_COLORS.yellow,
            "fill-opacity":
              annotation.annotation_id === highlightedAnnotationId
                ? "0.8"
                : "0.55",
          },
        );
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [annotations, highlightedAnnotationId, loading, unitRefs]);

  useEffect(() => {
    if (!jump || !renditionRef.current) return;
    const sectionTarget = bookRef.current?.spine.get(jump.locator - 1);
    const ref = unitRefs.find((row) => row.locator === jump.locator);
    const target = sectionTarget?.href ?? ref?.source_href;
    if (!target) return;
    placeRef.current = { ...placeRef.current, cfi: "" };
    void showPlaceRef.current(target).then(async () => {
      if (!jump.quote || !bookRef.current || !renditionRef.current) return;
      const section = bookRef.current.spine.get(jump.locator - 1);
      if (!section) return;
      try {
        await section.load(bookRef.current.load.bind(bookRef.current));
        const matches = section.find(jump.quote);
        if (matches.length !== 1) return;
        renditionRef.current.annotations.highlight(
          matches[0].cfi,
          {},
          undefined,
          "dt-epub-jump",
          { fill: "rgba(99, 102, 241, 0.35)" },
        );
        window.setTimeout(() => {
          renditionRef.current?.annotations.remove(matches[0].cfi, "highlight");
        }, 2200);
      } catch {
        // Reaching the requested locator is still useful if quote search fails.
      }
    });
  }, [jump, unitRefs]);

  const surface =
    preferences.readerTheme === "sepia"
      ? { background: "#f4ecd8", color: "#473c2c" }
      : preferences.readerTheme === "night"
        ? { background: "#16181d", color: "#e8e5df" }
        : { background: "var(--background)" };

  return (
    <div
      ref={rootRef}
      className="dt-reading-paper flex h-full min-h-0 flex-col overflow-hidden pb-[env(safe-area-inset-bottom)]"
      style={surface}
    >
      <div
        data-epub-reader-controls
        className="flex shrink-0 items-center gap-2 overflow-x-auto border-b border-[var(--border)] px-2 py-2 sm:px-3"
      >
        <ReaderDisplayControls
          preferences={preferences}
          onChange={updatePreferences}
          showEpubLayout
        />
      </div>
      {/* While paging, the side padding keeps the round arrows off the text. */}
      <div
        className={`relative min-h-0 flex-1 ${flow === "paged" ? "px-10 sm:px-14" : ""}`}
      >
        <div
          ref={hostRef}
          className="mx-auto h-full w-full"
          style={{
            maxWidth:
              flow === "scrolled"
                ? undefined
                : preferences.spreadMode === "none"
                  ? `calc(${preferences.lineWidth}ch + 4rem)`
                  : `calc(${preferences.lineWidth * 2}ch + 6rem)`,
            fontSize: `${preferences.fontSize}px`,
          }}
          aria-label={t("Immersive reading")}
        />
        {loading && (
          <div
            className="absolute inset-0 flex items-center justify-center gap-2 text-xs"
            style={surface}
          >
            <Loader2 size={15} className="animate-spin" />
            {t("Opening document…")}
          </div>
        )}
        {!loading && loadError && (
          <div
            role="alert"
            className="absolute inset-0 grid place-items-center p-8 text-center text-sm text-[var(--destructive)]"
          >
            {loadError}
          </div>
        )}
        {!loadError && flow === "paged" && (
          <>
            <button
              type="button"
              data-epub-reader-controls
              onClick={() => turnPage("previous")}
              className="absolute left-1 top-1/2 inline-flex h-8 w-8 sm:left-2 sm:h-10 sm:w-10 -translate-y-1/2 items-center justify-center rounded-full border border-current/20 bg-[color-mix(in_srgb,currentColor_8%,transparent)] text-inherit shadow-sm backdrop-blur transition hover:bg-[color-mix(in_srgb,currentColor_14%,transparent)]"
              aria-label={t("Previous")}
            >
              <ChevronLeft size={19} />
            </button>
            <button
              type="button"
              data-epub-reader-controls
              onClick={() => turnPage("next")}
              className="absolute right-1 top-1/2 inline-flex h-8 w-8 sm:right-2 sm:h-10 sm:w-10 -translate-y-1/2 items-center justify-center rounded-full border border-current/20 bg-[color-mix(in_srgb,currentColor_8%,transparent)] text-inherit shadow-sm backdrop-blur transition hover:bg-[color-mix(in_srgb,currentColor_14%,transparent)]"
              aria-label={t("Next")}
            >
              <ChevronRight size={19} />
            </button>
          </>
        )}
      </div>
      {lightbox && (
        <ReaderImageLightbox
          images={lightbox.images}
          index={lightbox.index}
          onIndexChange={(index) =>
            setLightbox((current) => (current ? { ...current, index } : current))
          }
          onClose={() => setLightbox(null)}
        />
      )}
    </div>
  );
}
