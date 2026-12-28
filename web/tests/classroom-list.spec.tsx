import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { classroom } from "@/features/classroom/api";
import ClassListPage from "@/features/classroom/components/ClassListPage";

vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

function mockEmptyList(canCreate: boolean) {
  vi.spyOn(classroom, "classes").mockResolvedValue({ classes: [], can_create: canCreate });
  vi.spyOn(classroom, "progress").mockResolvedValue({ classes: [] });
}

it("lets an admin create the first class", async () => {
  mockEmptyList(true);
  render(<ClassListPage />);
  expect(await screen.findByRole("button", { name: "Create class" })).toBeVisible();
  expect(screen.getByText("No classes yet.")).toBeVisible();
});

it("tells everyone else to ask an admin", async () => {
  mockEmptyList(false);
  render(<ClassListPage />);
  expect(
    await screen.findByText("No classes yet. Ask an admin to add you to one."),
  ).toBeVisible();
  expect(screen.queryByRole("button", { name: "Create class" })).toBeNull();
});
