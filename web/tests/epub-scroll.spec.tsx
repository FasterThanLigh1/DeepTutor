import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { EPUB_SETTLE_MS, holdEpubPlace } from "@/lib/epub-scroll";

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

it("follows the place while chapters are added above it, then lets go", () => {
  const scroller = document.createElement("div");
  let placeTop = 300;
  const onSettled = vi.fn();
  holdEpubPlace(() => ({ scroller, offset: placeTop - scroller.scrollTop }), onSettled);

  vi.advanceTimersByTime(100);
  expect(scroller.scrollTop).toBe(300);
  placeTop = 900;
  vi.advanceTimersByTime(100);
  expect(scroller.scrollTop).toBe(900);

  vi.advanceTimersByTime(EPUB_SETTLE_MS);
  expect(onSettled).toHaveBeenCalledTimes(1);
  placeTop = 2000;
  vi.advanceTimersByTime(1000);
  expect(scroller.scrollTop).toBe(900);
});

it("lets go at once when the reader moves", () => {
  const scroller = document.createElement("div");
  const onSettled = vi.fn();
  const release = holdEpubPlace(() => ({ scroller, offset: 300 - scroller.scrollTop }), onSettled);
  release();
  vi.advanceTimersByTime(500);
  expect(scroller.scrollTop).toBe(0);
  expect(onSettled).toHaveBeenCalledTimes(1);
});
