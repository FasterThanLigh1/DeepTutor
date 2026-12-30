import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { initI18n } from "@/i18n/init";

initI18n("en");

const fixture = vi.hoisted(() => {
  const rendition = {
    display: vi.fn(async (_target?: string) => undefined),
    currentLocation: vi.fn(() => ({ start: { cfi: "epubcfi(/6/2)" } })),
    next: vi.fn(async () => undefined),
    prev: vi.fn(async () => undefined),
    resize: vi.fn(),
    spread: vi.fn(),
    getContents: vi.fn(() => []),
    destroy: vi.fn(),
    on: vi.fn(),
    off: vi.fn(),
    annotations: { highlight: vi.fn(), remove: vi.fn() },
    hooks: { content: { register: vi.fn() } },
    themes: {
      registerCss: vi.fn(),
      select: vi.fn(),
      fontSize: vi.fn(),
      override: vi.fn(),
    },
  };
  return {
    rendition,
    locations: {
      generate: vi.fn(async () => []),
      percentageFromCfi: vi.fn((): number | null => null),
    },
    renderTo: vi.fn(() => rendition),
    apiFetch: vi.fn(async () => ({
      ok: true,
      arrayBuffer: async () => new ArrayBuffer(8),
    })),
  };
});

vi.mock("epubjs", () => ({
  default: () => ({
    open: async () => undefined,
    ready: Promise.resolve(),
    renderTo: fixture.renderTo,
    spine: { spineItems: [], get: () => ({ href: "one.xhtml" }) },
    locations: fixture.locations,
    destroy: vi.fn(),
  }),
}));
vi.mock("@/lib/api", () => ({ apiFetch: fixture.apiFetch }));
vi.mock("@/lib/reading-api", () => ({
  rawMaterialUrl: () => "/api/reading/materials/book/raw",
  renderMaterialUrl: () => "/api/reading/materials/book/render",
  getReadingPosition: async () => ({ locator: 1 }),
  saveReadingPosition: vi.fn(async () => undefined),
}));

import { EpubDocumentView } from "@/components/reading/EpubDocumentView";

let publisherParagraph: HTMLParagraphElement | null = null;
let themeStyle: HTMLStyleElement | null = null;

beforeEach(() => {
  fixture.locations.percentageFromCfi.mockReturnValue(null);
  fixture.rendition.currentLocation.mockReturnValue({
    start: { cfi: "epubcfi(/6/2)" },
  });
  fixture.rendition.themes.registerCss.mockReset();
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
    x: 0,
    y: 0,
    top: 0,
    left: 0,
    right: 900,
    bottom: 600,
    width: 900,
    height: 600,
    toJSON: () => ({}),
  });
});

afterEach(() => {
  publisherParagraph?.remove();
  themeStyle?.remove();
  publisherParagraph = null;
  themeStyle = null;
});

it("opens EPUB in single-page mode and keeps the CFI when switching spreads", async () => {
  render(
    <EpubDocumentView
      materialId="book"
      unitCount={1}
      unitRefs={[]}
      annotations={[]}
      jump={null}
      onSelection={() => undefined}
    />,
  );

  await waitFor(() =>
    expect(fixture.renderTo).toHaveBeenCalledWith(
      expect.any(Element),
      expect.objectContaining({ spread: "none" }),
    ),
  );
  fireEvent.click(screen.getByRole("button", { name: "Switch to two-page spread" }));

  await waitFor(() => expect(fixture.rendition.spread).toHaveBeenCalledWith("auto"));
  await waitFor(() =>
    expect(fixture.rendition.resize).toHaveBeenCalledWith(900, 600),
  );
  expect(fixture.rendition.display).toHaveBeenCalledWith("epubcfi(/6/2)");
  expect(JSON.parse(localStorage.getItem("dt.reader.textPreferences") || "{}"))
    .toMatchObject({ spreadMode: "auto" });
});

it("resolves outline anchors through epub.js spine-relative hrefs", async () => {
  const props = {
    materialId: "book",
    unitCount: 1,
    unitRefs: [],
    annotations: [],
    jump: null,
    onSelection: () => undefined,
  };
  const { rerender } = render(<EpubDocumentView {...props} />);
  await waitFor(() => expect(fixture.renderTo).toHaveBeenCalled());

  rerender(
    <EpubDocumentView
      {...props}
      headingJump={{
        id: "publisher-anchor",
        nonce: 1,
        locator: 1,
        sourceHref: "OEBPS/one.xhtml",
      }}
    />,
  );

  await waitFor(() =>
    expect(fixture.rendition.display).toHaveBeenCalledWith(
      "one.xhtml#publisher-anchor",
    ),
  );
  expect(fixture.rendition.display).not.toHaveBeenCalledWith(
    "OEBPS/one.xhtml#publisher-anchor",
  );
});

it("overrides a publisher's explicit paragraph and span ink and font", async () => {
  publisherParagraph = document.createElement("p");
  publisherParagraph.style.cssText =
    "font-family: monospace; font-size: 11px; color: #000";
  publisherParagraph.innerHTML =
    '<span style="font-family: monospace; font-size: 11px; color: #000">Publisher text</span>';
  document.body.appendChild(publisherParagraph);
  themeStyle = document.createElement("style");
  document.head.appendChild(themeStyle);
  fixture.rendition.themes.registerCss.mockImplementation((_name, css) => {
    themeStyle!.textContent = css;
  });
  localStorage.setItem(
    "dt.reader.textPreferences",
    JSON.stringify({ fontSize: 23, serif: false, readerTheme: "night", spreadMode: "auto" }),
  );
  render(
    <EpubDocumentView
      materialId="book"
      unitCount={1}
      unitRefs={[]}
      annotations={[]}
      jump={null}
      onSelection={() => undefined}
    />,
  );

  await waitFor(() =>
    expect(fixture.renderTo).toHaveBeenCalledWith(
      expect.any(Element),
      expect.objectContaining({ spread: "auto" }),
    ),
  );
  const publisherSpan = publisherParagraph.querySelector("span")!;
  await waitFor(() =>
    expect(getComputedStyle(publisherSpan).color).toBe("rgb(232, 229, 223)"),
  );
  expect(getComputedStyle(publisherParagraph).fontFamily).toContain("ui-sans-serif");
  expect(getComputedStyle(publisherSpan).fontFamily).toContain("ui-sans-serif");
  expect(getComputedStyle(publisherSpan).fontSize).toBe("23px");
  expect(fixture.rendition.themes.fontSize).toHaveBeenCalledWith("23px");
  fireEvent.click(screen.getByRole("button", { name: "Reset reading display" }));
  await waitFor(() =>
    expect(getComputedStyle(publisherSpan).color).toBe("rgb(0, 0, 0)"),
  );
  expect(JSON.parse(localStorage.getItem("dt.reader.textPreferences") || "{}"))
    .toMatchObject({ fontSize: 17, readerTheme: "auto", spreadMode: "none" });
});

it("drops a previous book's pending CFI before the next book relayout", async () => {
  const onSelection = () => undefined;
  const props = {
    unitCount: 1,
    unitRefs: [],
    annotations: [],
    jump: null,
    onSelection,
  };
  fixture.rendition.currentLocation.mockReturnValue({
    start: { cfi: "epubcfi(/6/old-book)" },
  });
  const { rerender } = render(
    <EpubDocumentView materialId="old-book" {...props} />,
  );
  await waitFor(() => expect(fixture.renderTo).toHaveBeenCalledTimes(1));
  fireEvent.click(screen.getByRole("button", { name: "Switch to two-page spread" }));
  await waitFor(() => expect(fixture.rendition.spread).toHaveBeenCalledWith("auto"));
  const oldCfiDisplays = fixture.rendition.display.mock.calls.filter(
    ([cfi]) => cfi === "epubcfi(/6/old-book)",
  ).length;

  fixture.rendition.currentLocation.mockReturnValue({
    start: { cfi: "epubcfi(/6/new-book)" },
  });
  rerender(<EpubDocumentView materialId="new-book" {...props} />);
  await waitFor(() => expect(fixture.renderTo).toHaveBeenCalledTimes(2));
  await waitFor(() =>
    expect(fixture.rendition.display).toHaveBeenLastCalledWith(
      "epubcfi(/6/new-book)",
    ),
  );
  expect(
    fixture.rendition.display.mock.calls.filter(
      ([cfi]) => cfi === "epubcfi(/6/old-book)",
    ),
  ).toHaveLength(oldCfiDisplays);
});

it("reports CFI progress inside the final chapter, including one-chapter books (#1673)", async () => {
  const progress = vi.fn();
  const visible = vi.fn();
  render(<EpubDocumentView materialId="book" unitCount={1}
    unitRefs={[{ locator: 1, source_href: "one.xhtml", title: "Only chapter" }]}
    annotations={[]} jump={null} onSelection={() => undefined}
    onProgressChange={progress} onVisibleLocatorChange={visible} />);
  await waitFor(() => expect(fixture.locations.generate).toHaveBeenCalledWith(1600));
  const relocated = fixture.rendition.on.mock.calls.find(([event]) => event === "relocated")?.[1] as unknown as (location: unknown) => void;
  fixture.locations.percentageFromCfi.mockReturnValue(0.32);
  relocated({ start: { href: "one.xhtml", cfi: "epubcfi(/6/2)", percentage: 0.32 }, atEnd: false });
  expect(visible).toHaveBeenLastCalledWith(1);
  expect(progress).toHaveBeenLastCalledWith(0.32);
  fixture.locations.percentageFromCfi.mockReturnValue(null);
  relocated({ start: { href: "one.xhtml", cfi: "epubcfi(/6/2)" } });
  expect(progress).toHaveBeenLastCalledWith(null);
  relocated({ start: { href: "one.xhtml", cfi: "epubcfi(/6/2)" }, atEnd: true });
  expect(progress).toHaveBeenLastCalledWith(1);
});

it("keeps turning pages with the arrow keys after an on-screen arrow is clicked", async () => {
  render(
    <EpubDocumentView
      materialId="book"
      unitCount={1}
      unitRefs={[]}
      annotations={[]}
      jump={null}
      onSelection={() => undefined}
    />,
  );
  await waitFor(() => expect(fixture.renderTo).toHaveBeenCalled());
  const nextButton = screen.getByRole("button", { name: "Next" });
  await waitFor(() => {
    fixture.rendition.next.mockClear();
    fireEvent.click(nextButton);
    expect(fixture.rendition.next).toHaveBeenCalled();
  });

  fixture.rendition.next.mockClear();
  fireEvent.keyDown(nextButton, { key: "ArrowRight" });
  expect(fixture.rendition.next).toHaveBeenCalledTimes(1);

  fireEvent.keyDown(
    screen.getByRole("button", { name: "Switch to two-page spread" }),
    { key: "ArrowRight" },
  );
  expect(fixture.rendition.next).toHaveBeenCalledTimes(2);
});

it("rebuilds the book at the same place when switching to continuous scrolling", async () => {
  fixture.renderTo.mockClear();
  localStorage.removeItem("dt.reader.textPreferences");
  render(
    <EpubDocumentView
      materialId="book"
      unitCount={1}
      unitRefs={[]}
      annotations={[]}
      jump={null}
      onSelection={() => undefined}
    />,
  );
  await waitFor(() => expect(fixture.renderTo).toHaveBeenCalledTimes(1));
  const relocated = fixture.rendition.on.mock.calls
    .filter(([name]) => name === "relocated")
    .at(-1)![1] as (location: unknown) => void;
  fireEvent.wheel(screen.getByLabelText("Immersive reading"));
  relocated({ start: { cfi: "epubcfi(/6/8)", href: "one.xhtml" } });

  fireEvent.click(screen.getByRole("button", { name: "Switch to continuous scrolling" }));

  await waitFor(() =>
    expect(fixture.renderTo).toHaveBeenLastCalledWith(
      expect.any(Element),
      expect.objectContaining({ manager: "continuous", flow: "scrolled" }),
    ),
  );
  await waitFor(() =>
    expect(fixture.rendition.display).toHaveBeenLastCalledWith("epubcfi(/6/8)"),
  );
  expect(screen.queryByRole("button", { name: "Next" })).toBeNull();
  expect(screen.getByRole("button", { name: "Switch to page turning" })).toBeInTheDocument();
  localStorage.removeItem("dt.reader.textPreferences");
});
