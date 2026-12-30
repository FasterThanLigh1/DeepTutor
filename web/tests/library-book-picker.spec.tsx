import { useState } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import KbDocumentsSection from "@/components/knowledge/KbDocumentsSection";
import { library, type LibraryBook } from "@/features/library/api";
import { LibraryBookPicker } from "@/features/library/components/LibraryBookPicker";
import { DEFAULT_UPLOAD_POLICY } from "@/lib/knowledge-helpers";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/features/knowledge/api/files", async (original) => ({
  ...(await original<typeof import("@/features/knowledge/api/files")>()),
  listKnowledgeBaseFiles: async () => [],
}));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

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

const novel = book({ id: "b2", title: "Novel", format: "epub" });

function Picker({ extensions = [".pdf", ".epub"], initial = [] as LibraryBook[] }) {
  const [selected, setSelected] = useState(initial);
  return (
    <LibraryBookPicker
      selected={selected}
      onChange={setSelected}
      uploadPolicy={{ extensions }}
    />
  );
}

const openPicker = () =>
  fireEvent.click(screen.getByRole("button", { name: "Choose from Shared Library" }));

beforeEach(() => vi.restoreAllMocks());

it("chooses a book, keeps it listed when closed, and lets it be removed", async () => {
  vi.spyOn(library, "books").mockResolvedValue({ books: [book(), novel], can_review: false });
  render(<Picker />);

  openPicker();
  fireEvent.click(await screen.findByRole("checkbox", { name: "Biology" }));
  openPicker();

  expect(screen.getByText("Biology")).toBeVisible();
  expect(screen.queryByText("Novel")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Remove: Biology" }));
  expect(screen.queryByText("Biology")).toBeNull();
});

it("disables books the index engine cannot use and says why", async () => {
  vi.spyOn(library, "books").mockResolvedValue({ books: [book(), novel], can_review: false });
  render(<Picker extensions={[".pdf"]} />);

  openPicker();
  expect(await screen.findByRole("checkbox", { name: "Novel" })).toBeDisabled();
  expect(screen.getByRole("checkbox", { name: "Biology" })).toBeEnabled();
  expect(screen.getByText("This index engine cannot use this file type.")).toBeVisible();
});

it("lets a chosen book be cleared after the engine stops accepting it", async () => {
  vi.spyOn(library, "books").mockResolvedValue({ books: [novel], can_review: false });
  render(<Picker extensions={[".pdf"]} initial={[novel]} />);

  openPicker();
  const choice = await screen.findByRole("checkbox", { name: "Novel" });
  expect(choice).toBeEnabled();
  fireEvent.click(choice);
  expect(choice).not.toBeChecked();
});

it("offers a retry when the library cannot be loaded", async () => {
  vi.spyOn(library, "books")
    .mockRejectedValueOnce(new Error("Offline"))
    .mockResolvedValue({ books: [book()], can_review: false });
  render(<Picker />);

  openPicker();
  expect(await screen.findByText("Offline")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByRole("checkbox", { name: "Biology" })).toBeVisible();
});

it("adds only library books to an existing knowledge base", async () => {
  vi.spyOn(library, "books").mockResolvedValue({ books: [book()], can_review: false });
  const onUpload = vi.fn(async () => {});
  render(
    <KbDocumentsSection
      kb={{ name: "science", status: "ready" }}
      uploadPolicy={DEFAULT_UPLOAD_POLICY}
      history={[]}
      onClearHistory={() => {}}
      onUpload={onUpload}
    />,
  );
  const upload = screen.getByRole("button", { name: "Upload" });
  expect(upload).toBeDisabled();

  openPicker();
  fireEvent.click(await screen.findByRole("checkbox", { name: "Biology" }));
  expect(upload).toBeEnabled();
  fireEvent.click(upload);

  await waitFor(() => expect(onUpload).toHaveBeenCalledWith([], undefined, ["b1"]));
  await waitFor(() => expect(upload).toBeDisabled());
});
