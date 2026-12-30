"use client";

import { useState } from "react";
import { library, type LibraryBook } from "../api";

/** The book's cover, or its title on a plain cover when there is no picture. */
export function BookCover({ book, small = false }: { book: LibraryBook; small?: boolean }) {
  const [failed, setFailed] = useState(false);
  const frame = `aspect-[5/7] shrink-0 overflow-hidden border border-[var(--border)] bg-[var(--muted)] ${
    small ? "w-12 rounded" : "w-full rounded-lg"
  }`;

  if (!book.has_cover || failed) {
    return (
      <div aria-hidden className={`${frame} flex items-center justify-center`}>
        {!small && (
          <span className="line-clamp-5 break-words px-4 text-center text-base font-semibold text-[var(--foreground)]">
            {book.title}
          </span>
        )}
      </div>
    );
  }
  return (
    <div className={frame}>
      <img
        src={library.coverUrl(book.id)}
        alt=""
        loading="lazy"
        className="h-full w-full object-contain"
        onError={() => setFailed(true)}
      />
    </div>
  );
}
