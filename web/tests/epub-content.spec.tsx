import { expect, it } from "vitest";
import { removeContainerTooltips } from "@/lib/epub-content";

it("turns chapter tooltips into labels and leaves inline ones alone", () => {
  const doc = new DOMParser().parseFromString(
    '<section title="Chapter XV"><abbr title="Doctor">Dr</abbr></section>',
    "text/html",
  );
  removeContainerTooltips(doc);
  const section = doc.querySelector("section");
  expect(section?.hasAttribute("title")).toBe(false);
  expect(section?.getAttribute("aria-label")).toBe("Chapter XV");
  expect(doc.querySelector("abbr")?.getAttribute("title")).toBe("Doctor");
});
