import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { NotificationBell } from "@/features/classroom/components/NotificationBell";
import * as api from "@/lib/api";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("@/hooks/useAuthStatus", () => ({ useAuthStatus: () => ({ canUseClasses: true }) }));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, values: Record<string, unknown> = {}) =>
      key.replace(/\{\{(\w+)\}\}/g, (_, name) => String(values[name])),
    i18n: { language: "en" },
  }),
}));

const item = (id: string, kind: string, read = false) => ({
  id,
  kind,
  class_id: "c1",
  class_name: "Math",
  created_at: new Date().toISOString(),
  read,
});

let items: ReturnType<typeof item>[];
let calls: string[];

beforeEach(() => {
  vi.restoreAllMocks();
  push.mockClear();
  calls = [];
  items = [item("n2", "certificate_issued"), item("n1", "student_added")];
  vi.spyOn(api, "apiFetch").mockImplementation(async (url, init) => {
    const path = String(url).split("/api/classroom")[1].split("?")[0];
    if (init?.method === "POST") {
      calls.push(path);
      items = items.map((row) =>
        path.includes(row.id) || path.endsWith("read-all") ? { ...row, read: true } : row,
      );
    }
    const unread = items.filter((row) => !row.read).length;
    return new Response(JSON.stringify({ items, unread }));
  });
});

const openPanel = async (name: string) => {
  const user = userEvent.setup();
  render(<NotificationBell />);
  await user.click(await screen.findByRole("button", { name }));
  return { user, panel: screen.getByRole("dialog", { name: "Notifications" }) };
};

it("counts unread ones and lists them without marking any", async () => {
  const { user, panel } = await openPanel("Notifications, 2 unread");
  expect(within(panel).getByText("You received a certificate for Math")).toBeInTheDocument();
  expect(within(panel).getByText("You were added to Math")).toBeInTheDocument();
  expect(within(panel).getAllByText("Unread")).toHaveLength(2);
  expect(calls).toEqual([]);

  await user.keyboard("{Escape}");
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Notifications, 2 unread" })).toHaveFocus();
});

it.each([
  ["You received a certificate for Math", "/notifications/n2/read", "/classes/certificates"],
  ["You were added to Math", "/notifications/n1/read", "/classes/c1"],
])("marks %j read and opens it", async (sentence, request, href) => {
  const { user } = await openPanel("Notifications, 2 unread");
  await user.click(screen.getByText(sentence));
  // The pushed URL also carries the workspace scope.
  await waitFor(() => expect(push.mock.calls[0]?.[0]?.split("?")[0]).toBe(href));
  expect(calls).toEqual([request]);
  expect(screen.getByRole("button", { name: "Notifications, 1 unread" })).toBeInTheDocument();
});

it("marks all read", async () => {
  const { user, panel } = await openPanel("Notifications, 2 unread");
  await user.click(within(panel).getByRole("button", { name: "Mark all read" }));
  await waitFor(() => expect(screen.queryByText("Unread")).not.toBeInTheDocument());
  expect(calls).toEqual(["/notifications/read-all"]);
  expect(screen.getByRole("button", { name: "Notifications" })).toHaveTextContent("");
});

it("says when there is nothing yet", async () => {
  items = [];
  const { panel } = await openPanel("Notifications");
  expect(await within(panel).findByText("No notifications yet")).toBeInTheDocument();
});

it("shows a load error in the panel", async () => {
  vi.spyOn(api, "apiFetch").mockRejectedValue(new Error("offline"));
  const { panel } = await openPanel("Notifications");
  expect(await within(panel).findByRole("alert")).toHaveTextContent("Could not load notifications");
});
