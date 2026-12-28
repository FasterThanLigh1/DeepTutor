const MAX_FILE_BYTES = 100_000;

type GuidelineFile = { text: string } | { problem: "too-large" | "not-text" };

/** Read an uploaded Markdown file, refusing files that are not UTF-8 text. */
export async function readGuidelineFile(file: Blob): Promise<GuidelineFile> {
  if (file.size > MAX_FILE_BYTES) return { problem: "too-large" };
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
    return text.includes("\0") ? { problem: "not-text" } : { text };
  } catch {
    return { problem: "not-text" };
  }
}
