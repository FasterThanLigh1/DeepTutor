/** How long epub.js can keep moving the text after it opens a place. */
export const EPUB_SETTLE_MS = 1500;
const SETTLE_CHECK_MS = 50;
const ALIGNED_WITHIN_PX = 1;

export type EpubSectionContents = {
  sectionIndex: number;
  document?: Document;
  range: (cfi: string) => Range | null | undefined;
  cfiFromNode: (node: Node) => string;
};

/** Distance from the top of the scroller to a CFI, `href#id` or `href`, if it is rendered. */
export function epubTargetOffset(
  scroller: HTMLElement,
  contents: EpubSectionContents | undefined,
  target: string,
): number | null {
  const doc = contents?.document;
  const frame = doc?.defaultView?.frameElement;
  if (!contents || !doc || !frame) return null;
  let top = 0;
  if (target.startsWith("epubcfi(")) {
    const range = contents.range(target);
    if (!range) return null;
    top = range.getBoundingClientRect().top;
  } else {
    const id = target.split("#")[1];
    const element = id ? doc.getElementById(id) : null;
    if (element) top = element.getBoundingClientRect().top;
  }
  return (
    frame.getBoundingClientRect().top + top - scroller.getBoundingClientRect().top
  );
}

/** The exact CFI of an `href#id` or `href`, which epub.js reports a page early. */
export function epubTargetCfi(
  contents: EpubSectionContents | undefined,
  target: string,
): string {
  if (target.startsWith("epubcfi(")) return target;
  const doc = contents?.document;
  if (!contents || !doc?.body) return "";
  const id = target.split("#")[1];
  const node =
    (id ? doc.getElementById(id) : null) ?? doc.body.firstElementChild ?? doc.body;
  return contents.cfiFromNode(node);
}

/**
 * Keep a place at the top while epub.js adds the chapters around it, which
 * otherwise pushes the text pages away. Returns a function that lets go early.
 */
export function holdEpubPlace(
  align: () => { scroller: HTMLElement; offset: number } | null,
  onSettled: () => void,
): () => void {
  const startedAt = Date.now();
  const release = () => {
    clearInterval(timer);
    onSettled();
  };
  const timer = setInterval(() => {
    const place = align();
    if (place && Math.abs(place.offset) > ALIGNED_WITHIN_PX) {
      place.scroller.scrollTop += place.offset;
    }
    if (Date.now() - startedAt >= EPUB_SETTLE_MS) release();
  }, SETTLE_CHECK_MS);
  return release;
}
