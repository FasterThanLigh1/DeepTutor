import type { LibraryBook } from "./api";

const BYTES_PER_MB = 1024 * 1024;
export const MAX_BOOK_MB = 200;
export const MAX_COVER_MB = 10;

export const isLargerThan = (file: File, megabytes: number) => file.size > megabytes * BYTES_PER_MB;

/** Compare without case or accents, so "toan" finds "Toán". */
function searchable(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/đ/gi, "d")
    .toLowerCase();
}

export function filterBooks(books: LibraryBook[], query: string, subject: string): LibraryBook[] {
  const words = searchable(query).split(/\s+/).filter(Boolean);
  return books.filter((book) => {
    if (subject && book.subject !== subject) return false;
    const text = searchable(`${book.title} ${book.author} ${book.subject}`);
    return words.every((word) => text.includes(word));
  });
}

/** Whether a knowledge base with this upload policy can index the book. */
export function isFormatAccepted(
  book: LibraryBook,
  policy: { extensions: string[]; allow_any_extension?: boolean },
): boolean {
  return (
    Boolean(policy.allow_any_extension) ||
    policy.extensions.length === 0 ||
    policy.extensions.some((extension) => extension.toLowerCase() === `.${book.format}`)
  );
}

export function subjectsOf(books: LibraryBook[]): string[] {
  return [...new Set(books.map((book) => book.subject))].sort((a, b) => a.localeCompare(b));
}

/** "Deep_Learning-2nd.pdf" -> "Deep Learning 2nd" */
export function titleFromFilename(filename: string): string {
  return filename
    .replace(/\.(pdf|epub)(\.zip)?$/i, "")
    .replace(/[_-]+/g, " ")
    .trim();
}
