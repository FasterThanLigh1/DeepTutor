import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { classroom, type ClassDetail } from "@/features/classroom/api";
import ClassPage from "@/features/classroom/components/ClassPage";

vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

const detail: ClassDetail = {
  id: "c1",
  name: "IPMS",
  can_manage: true,
  can_administer: true,
  teacher: null,
  knowledge_bases: [],
  quizzes: [],
  students: [],
};
const teachers = [
  { id: "t1", username: "tina" },
  { id: "t2", username: "tom" },
];

function mockClass(overrides: Partial<ClassDetail> = {}, accounts = teachers) {
  const current = { ...detail, ...overrides };
  vi.spyOn(classroom, "getClass").mockImplementation(async () => ({ ...current }));
  vi.spyOn(classroom, "guideline").mockResolvedValue({ content: "", blocks: [], done: [] });
  vi.spyOn(classroom, "bank").mockResolvedValue({ questions: [] });
  vi.spyOn(classroom, "grades").mockResolvedValue({ students: [] });
  vi.spyOn(classroom, "students").mockResolvedValue({ students: [] });
  vi.spyOn(classroom, "shareableKbs").mockResolvedValue({ names: [] });
  const list = vi.spyOn(classroom, "teachers").mockResolvedValue({ teachers: accounts });
  const assign = vi.spyOn(classroom, "setTeacher").mockImplementation(async (_, teacherId) => {
    current.teacher = teacherId;
  });
  return { list, assign };
}

beforeEach(() => {
  vi.restoreAllMocks();
});

it("lets an admin assign and remove the teacher", async () => {
  const { assign } = mockClass();
  const user = userEvent.setup();
  render(<ClassPage classId="c1" />);
  const select = await screen.findByRole("combobox", { name: "Teacher" });
  expect(select).toHaveDisplayValue("No teacher");

  await user.selectOptions(select, "tom");
  expect(assign).toHaveBeenLastCalledWith("c1", "t2");
  await waitFor(() => expect(select).toHaveDisplayValue("tom"));

  await user.selectOptions(select, "No teacher");
  expect(assign).toHaveBeenLastCalledWith("c1", null);
  await waitFor(() => expect(select).toHaveDisplayValue("No teacher"));
});

it("keeps rename, delete and the teacher choice away from teachers", async () => {
  const { list } = mockClass({ can_administer: false, teacher: "t1" });
  render(<ClassPage classId="c1" />);
  expect(await screen.findByRole("combobox", { name: "Add student" })).toBeInTheDocument();
  expect(screen.queryByRole("combobox", { name: "Teacher" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Rename" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Delete class" })).toBeNull();
  expect(list).not.toHaveBeenCalled();
});

it("says what to do when there are no teacher accounts", async () => {
  mockClass({}, []);
  render(<ClassPage classId="c1" />);
  expect(await screen.findByText(/No teacher accounts yet/)).toBeInTheDocument();
});

it("opens the answer a dashboard link points at", async () => {
  Element.prototype.scrollIntoView = vi.fn();
  window.location.hash = "#submission-x1";
  mockClass();
  const written = [{ index: 0, prompt: "Why?", answer: "Because", max_points: 2, points: null }];
  const result = { status: "pending" as const, score: 0, max_score: 2, quiz_id: "q1", written };
  vi.spyOn(classroom, "grades").mockResolvedValue({
    students: [
      {
        student: "s1",
        username: "sam",
        completion: 100,
        eligible: false,
        certificate_id: null,
        grades: [
          { ...result, id: "x1", title: "Essay" },
          { ...result, id: "x2", title: "Other" },
        ],
      },
    ],
  });
  render(<ClassPage classId="c1" />);
  const target = (await screen.findByText("Essay")).closest("details");
  await waitFor(() => expect(target).toHaveAttribute("open"));
  expect(screen.getByText("Other").closest("details")).not.toHaveAttribute("open");
  window.location.hash = "";
});
