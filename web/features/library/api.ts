import { apiUrl, requestJson, requestVoid } from "@/lib/api";

export type BookStatus = "pending" | "approved" | "rejected";

export type LibraryBook = {
  id: string;
  title: string;
  author: string;
  subject: string;
  format: "pdf" | "epub";
  byte_size: number;
  status: BookStatus;
  created_at: string;
  has_cover: boolean;
  /** Why an admin rejected it; blank for other readers. */
  reason: string;
  /** Only sent to admins and to the uploader. */
  uploader_name: string;
};

export type NewBook = {
  file: File;
  title: string;
  author: string;
  subject: string;
  cover: File | null;
};

type BookList = { books: LibraryBook[] };

const LIBRARY = "/api/library";
const bookPath = (bookId: string, action = "") =>
  apiUrl(`${LIBRARY}/books/${encodeURIComponent(bookId)}${action}`);

function newBookForm({ file, title, author, subject, cover }: NewBook): FormData {
  const form = new FormData();
  form.append("file", file);
  form.append("title", title);
  form.append("author", author);
  form.append("subject", subject);
  if (cover) form.append("cover", cover);
  return form;
}

export const library = {
  books: () => requestJson<BookList & { can_review: boolean }>(apiUrl(`${LIBRARY}/books`)),
  submissions: () => requestJson<BookList>(apiUrl(`${LIBRARY}/submissions`)),
  pending: () => requestJson<BookList>(apiUrl(`${LIBRARY}/pending`)),
  submit: (book: NewBook) =>
    requestJson<LibraryBook>(apiUrl(`${LIBRARY}/books`), {
      method: "POST",
      body: newBookForm(book),
    }),
  approve: (bookId: string) =>
    requestJson<LibraryBook>(bookPath(bookId, "/approve"), { method: "POST" }),
  reject: (bookId: string, reason: string) =>
    requestJson<LibraryBook>(bookPath(bookId, "/reject"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason }),
    }),
  remove: (bookId: string) => requestVoid(bookPath(bookId), { method: "DELETE" }),
  open: (bookId: string) =>
    requestJson<{ workspace_id: string }>(bookPath(bookId, "/open"), { method: "POST" }),
  fileUrl: (bookId: string) => bookPath(bookId, "/file"),
  coverUrl: (bookId: string) => bookPath(bookId, "/cover"),
};
