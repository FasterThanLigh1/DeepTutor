import assert from "node:assert/strict";
import test from "node:test";

import {
  epubKeyAction,
  connectNonLinearSections,
  directionForEpubLayout,
  hrefKey,
  locatorForEpubHref,
  resolveEpubPageTurnSwipe,
} from "../lib/epub-page-turn";

test("horizontal swipes turn pages but vertical scrolls do not", () => {
  assert.equal(resolveEpubPageTurnSwipe(200, 100, 100, 105), "next");
  assert.equal(resolveEpubPageTurnSwipe(100, 100, 200, 105), "previous");
  assert.equal(resolveEpubPageTurnSwipe(100, 100, 140, 100), null);
  assert.equal(resolveEpubPageTurnSwipe(100, 100, 160, 180), null);
});

test("RTL reverses physical rendition direction", () => {
  assert.equal(directionForEpubLayout("next", false), "next");
  assert.equal(directionForEpubLayout("next", true), "previous");
  assert.equal(directionForEpubLayout("previous", true), "next");
});

test("source hrefs map to the server locator despite encoding and base paths", () => {
  const refs = [
    { locator: 1, source_href: "OEBPS/chapters/one.xhtml" },
    { locator: 2, source_href: "OEBPS/chapters/two%20words.xhtml" },
  ];
  assert.equal(locatorForEpubHref("OEBPS/chapters/one.xhtml#p1", refs), 1);
  assert.equal(locatorForEpubHref("chapters/two words.xhtml", refs), 2);
  assert.equal(locatorForEpubHref("missing.xhtml", refs), 0);
  assert.equal(hrefKey("./chapter.xhtml#here"), "chapter.xhtml");
});

test("pages outside the reading order lead to their nearest chapters", () => {
  const section = (linear: boolean) => ({
    linear,
    next: () => undefined,
    prev: () => undefined,
  });
  const [cover, first, notes, last, appendix] = [
    section(false),
    section(true),
    section(false),
    section(true),
    section(false),
  ];
  const firstNext = first.next;
  connectNonLinearSections([cover, first, notes, last, appendix]);

  assert.equal(cover.next(), first);
  assert.equal(cover.prev(), undefined);
  assert.equal(notes.next(), last);
  assert.equal(notes.prev(), first);
  assert.equal(appendix.next(), undefined);
  assert.equal(appendix.prev(), last);
  assert.equal(first.next, firstNext);
});

function keyPress(key: string, options: Partial<KeyboardEvent> = {}) {
  const target = { closest: () => null } as unknown as EventTarget;
  return { key, target, metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, ...options };
}

test("arrow keys turn pages in the paged flow only sideways", () => {
  assert.deepEqual(epubKeyAction(keyPress("ArrowRight"), "paged"), { type: "turn", direction: "next" });
  assert.equal(epubKeyAction(keyPress("ArrowDown"), "paged"), null);
});

test("keys scroll the book in the scrolled flow", () => {
  const step = (sign: number) => ({ type: "scroll", unit: "step", sign });
  const screen = (sign: number) => ({ type: "scroll", unit: "screen", sign });
  assert.deepEqual(epubKeyAction(keyPress("ArrowDown"), "scrolled"), step(1));
  assert.deepEqual(epubKeyAction(keyPress("ArrowUp"), "scrolled"), step(-1));
  assert.deepEqual(epubKeyAction(keyPress("PageDown"), "scrolled"), screen(1));
  assert.deepEqual(epubKeyAction(keyPress(" ", { shiftKey: true }), "scrolled"), screen(-1));
  assert.equal(epubKeyAction(keyPress("ArrowDown", { metaKey: true }), "scrolled"), null);
});

test("a focused reader button such as fullscreen keeps the arrow keys working", () => {
  const buttonTarget = (isControl: boolean) =>
    ({
      closest: (selector: string) =>
        selector === "[data-epub-reader-controls]" ? (isControl ? {} : null) : {},
    }) as unknown as EventTarget;
  const press = (isControl: boolean) =>
    epubKeyAction(keyPress("ArrowRight", { target: buttonTarget(isControl) }), "paged");
  assert.deepEqual(press(true), { type: "turn", direction: "next" });
  assert.equal(press(false), null);
});

test("keys typed into a field never move the book", () => {
  const target = {
    closest: (selector: string) => (selector.includes("textarea") ? {} : null),
  } as unknown as EventTarget;
  for (const key of ["ArrowDown", "ArrowRight", " "]) {
    assert.equal(epubKeyAction(keyPress(key, { target }), "scrolled"), null);
  }
});
