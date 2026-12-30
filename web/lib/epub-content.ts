/** Containers whose tooltip would follow the pointer across the whole text. */
const TITLED_CONTAINER_SELECTOR = ["body", "section", "article", "div"]
  .map((tag) => `${tag}[title]`)
  .join(",");

/** Keep chapter labels for screen readers without a tooltip over the words. */
export function removeContainerTooltips(doc: Document): void {
  for (const element of doc.querySelectorAll(TITLED_CONTAINER_SELECTOR)) {
    const title = element.getAttribute("title") ?? "";
    element.removeAttribute("title");
    if (title && !element.hasAttribute("aria-label")) {
      element.setAttribute("aria-label", title);
    }
  }
}
