import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { library, type LibraryBook } from "@/features/library/api";
import { filterBooks, titleFromFilename } from "@/features/library/books";
import LibraryPage from "@/features/library/components/LibraryPage";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("react-i18next", () => ({ useTranslation: () => ({
    t: (key: string, values?: { name?: string }) =>
      values?.name ? key.replace("{{name}}", values.name) : key,
  }),
 }));

const book = (overrides: Partial<LibraryBook> = {}): LibraryBook => ({
  id: "b1",
  title: "Biology",
  author: "A. Author",
  subject: "Science",
  format: "pdf",
  byte_size: 1024,
  status: "approved",
  created_at: "2026-01-01T00:00:00Z",
  has_cover: false,
  reason: "",
  uploader_name: "",
  ...overrides,
});

function mockLibrary({
  books = [] as LibraryBook[],
  submissions = [] as LibraryBook[],
  pending = [] as LibraryBook[],
  canReview = false,
} = {}) {
  vi.spyOn(library, "books").mockResolvedValue({ books, can_review: canReview });
  vi.spyOn(library, "submissions").mockResolvedValue({ books: submissions });
  return vi.spyOn(library, "pending").mockResolvedValue({ books: pending });
}

beforeEach(() => {
  vi.restoreAllMocks();
  push.mockReset();
});

it("lets a reader open a book but not review or remove one", async () => {
  const pending = mockLibrary({ books: [book()] });
  vi.spyOn(library, "open").mockResolvedValue({ workspace_id: "rw_1" });
  render(<LibraryPage />);

  fireEvent.click(await screen.findByRole("button", { name: "Read book: Biology" }));
  await waitFor(() => expect(push).toHaveBeenCalledWith("/learning/reading/rw_1"));
  expect(screen.getByRole("link", { name: "Download: Biology" })).toBeVisible();
  expect(screen.queryByRole("button", { name: "Remove: Biology" })).toBeNull();
  expect(screen.queryByRole("button", { name: /To review/ })).toBeNull();
  expect(pending).not.toHaveBeenCalled();
});

it("tells every reader who uploaded a book", async () => {
  mockLibrary({ books: [book({ uploader_name: "Sam Example" })] });
  render(<LibraryPage />);
  expect(await screen.findByText("Uploaded by Sam Example")).toBeVisible();
});

it("lets an admin reject a book only with a reason", async () => {
  const waiting = book({ status: "pending", uploader_name: "sam" });
  mockLibrary({ pending: [waiting], canReview: true });
  const reject = vi
    .spyOn(library, "reject")
    .mockResolvedValue({ ...waiting, status: "rejected", reason: "Pages missing" });
  render(<LibraryPage />);

  fireEvent.click(await screen.findByRole("button", { name: /To review/ }));
  fireEvent.click(screen.getByRole("button", { name: "Reject" }));
  const confirm = screen.getByRole("button", { name: "Reject book" });
  expect(confirm).toBeDisabled();
  fireEvent.change(screen.getByLabelText("Reason for rejecting"), {
    target: { value: "Pages missing" },
  });
  fireEvent.click(confirm);
  await waitFor(() => expect(reject).toHaveBeenCalledWith("b1", "Pages missing"));
  expect(await screen.findByText("{{title}} was rejected.")).toBeVisible();
});

it("shows the uploader why a book was rejected", async () => {
  mockLibrary({ submissions: [book({ status: "rejected", reason: "Pages missing" })] });
  render(<LibraryPage />);
  fireEvent.click(await screen.findByRole("button", { name: /Your uploads/ }));
  expect(screen.getByText(/Pages missing/)).toBeVisible();
});

it("keeps what was typed when an upload fails, and asks before discarding it", async () => {
  mockLibrary();
  vi.spyOn(library, "submit").mockRejectedValue(new Error("Already in the library"));
  render(<LibraryPage />);
  await screen.findByText("No books yet");
  fireEvent.click(screen.getByRole("button", { name: "Upload book" }));

  const file = new File(["%PDF"], "Deep_Learning.pdf", { type: "application/pdf" });
  fireEvent.change(screen.getByLabelText(/PDF or EPUB file/), { target: { files: [file] } });
  expect(screen.getByLabelText("Title")).toHaveValue("Deep Learning");
  fireEvent.change(screen.getByLabelText("Author"), { target: { value: "A. Author" } });
  fireEvent.change(screen.getByLabelText("Subject"), { target: { value: "AI" } });
  fireEvent.submit(screen.getByLabelText("Title").closest("form")!);

  expect(await screen.findByText("Already in the library")).toBeVisible();
  expect(screen.getByLabelText("Author")).toHaveValue("A. Author");
  fireEvent.click(screen.getByRole("button", { name: "Close" }));
  expect(screen.getByText("Discard this upload?")).toBeVisible();
});

it("finds books without accents and by subject", () => {
  const books = [
    book({ id: "1", title: "Đại số", subject: "Toán" }),
    book({ id: "2", title: "Biology" }),
  ];
  expect(filterBooks(books, "dai toan", "").map(({ id }) => id)).toEqual(["1"]);
  expect(filterBooks(books, "", "Science").map(({ id }) => id)).toEqual(["2"]);
  expect(titleFromFilename("Deep_Learning-2nd.epub.zip")).toBe("Deep Learning 2nd");
});
