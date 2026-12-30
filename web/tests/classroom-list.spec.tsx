import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import {
  classroom,
  type ClassSummary,
  type MyClass,
  type SchoolOverview,
  type TeacherBoard,
} from "@/features/classroom/api";
import ClassListPage from "@/features/classroom/components/ClassListPage";

vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

const summary = (overrides: Partial<ClassSummary> = {}): ClassSummary => ({
  id: "c1",
  name: "IPMS",
  students: 2,
  submitted: 1,
  expected: 4,
  average: null,
  to_mark: 0,
  overdue: 0,
  ...overrides,
});
const MATHS = summary({ id: "c2", name: "Maths", average: 70, submitted: 4 });
const answer = (submission_id: string, class_id = "c1") => ({
  student: "s1",
  username: "sam",
  class_id,
  class_name: class_id,
  submission_id,
  quiz_title: "Essay",
});

function mockList(dashboard: "admin" | "teacher" | null, classes: ClassSummary[] = []) {
  vi.spyOn(classroom, "classes").mockResolvedValue({
    classes: classes.map(({ id, name }) => ({ id, name })),
    can_create: dashboard === "admin",
    dashboard,
  });
  vi.spyOn(classroom, "myClasses").mockResolvedValue({ classes: [] });
  vi.spyOn(classroom, "progress").mockResolvedValue({ classes: [] });
}

function mockTeacher(board: Partial<TeacherBoard> = {}) {
  const full: TeacherBoard = {
    classes: [],
    to_mark: [],
    overdue: [],
    certificates_due: [],
    quiz_results: [],
    ...board,
  };
  mockList("teacher", full.classes);
  return vi.spyOn(classroom, "teacherBoard").mockResolvedValue(full);
}

function mockAdmin(classes: SchoolOverview["classes"] = []) {
  mockList("admin", classes);
  vi.spyOn(classroom, "schoolOverview").mockResolvedValue({
    classes,
    students: 9,
    teachers: [{ id: "t1", username: "tina" }],
  });
}

const rowNames = () =>
  within(screen.getByRole("table"))
    .getAllByRole("link")
    .map((link) => link.textContent);

beforeEach(() => {
  vi.restoreAllMocks();
  sessionStorage.clear();
});

it("lets an admin create the first class", async () => {
  mockAdmin();
  render(<ClassListPage />);
  expect(await screen.findByRole("button", { name: "Create class" })).toBeVisible();
  expect(screen.getByText("No classes yet.")).toBeVisible();
});

it("tells a student without a class to ask an admin, and loads no dashboard", async () => {
  const board = mockTeacher();
  mockList(null);
  render(<ClassListPage />);
  expect(await screen.findByText("No classes yet. Ask an admin to add you to one.")).toBeVisible();
  expect(screen.queryByRole("button", { name: "Create class" })).toBeNull();
  expect(board).not.toHaveBeenCalled();
});

it("tells a teacher without a class to ask for one", async () => {
  mockTeacher();
  render(<ClassListPage />);
  expect(await screen.findByText("No classes yet. Ask an admin to assign you one.")).toBeVisible();
});

it("links a teacher straight to the answer and the student", async () => {
  const { submission_id: _, quiz_title: __, ...sam } = answer("x1");
  mockTeacher({
    classes: [summary()],
    to_mark: [answer("x1")],
    overdue: [{ ...sam, quiz_titles: ["Essay"] }],
  });
  render(<ClassListPage />);
  const marking = await screen.findByRole("region", { name: /To mark/ });
  expect(within(marking).getByRole("link")).toHaveAttribute("href", "/classes/c1#submission-x1");
  const overdue = screen.getByRole("region", { name: /Needs attention/ });
  expect(within(overdue).getByRole("link")).toHaveAttribute("href", "/classes/c1#student-s1");
  expect(screen.getByRole("cell", { name: "25%" })).toBeVisible();
  expect(screen.queryByRole("columnheader", { name: "Teacher" })).toBeNull();
  expect(screen.queryByRole("combobox")).toBeNull();
});

it("shows one class at a time, and remembers it for the visit", async () => {
  mockTeacher({ classes: [summary(), MATHS], to_mark: [answer("x1"), answer("x2", "c2")] });
  const view = render(<ClassListPage />);
  await userEvent.selectOptions(await screen.findByRole("combobox"), "Maths");
  const links = () =>
    within(screen.getByRole("region", { name: /To mark/ })).getAllByRole("link");
  expect(links().map((link) => link.getAttribute("href"))).toEqual(["/classes/c2#submission-x2"]);
  view.unmount();
  render(<ClassListPage />);
  expect(await screen.findByRole("combobox")).toHaveValue("c2");
  expect(links()).toHaveLength(1);
});

it("shows the first five rows until asked for all", async () => {
  const to_mark = Array.from({ length: 7 }, (_, index) => answer(`x${index}`));
  mockTeacher({ classes: [summary()], to_mark });
  render(<ClassListPage />);
  const marking = await screen.findByRole("region", { name: /To mark/ });
  expect(within(marking).getAllByRole("link")).toHaveLength(5);
  await userEvent.click(within(marking).getByRole("button", { name: /Show all/ }));
  expect(within(marking).getAllByRole("link")).toHaveLength(7);
});

it("lets an admin assign a teacher to a class without one", async () => {
  mockAdmin([
    { ...summary(), teacher: null },
    { ...MATHS, teacher: { username: "tom" } },
  ]);
  const assign = vi.spyOn(classroom, "setTeacher").mockResolvedValue({});
  render(<ClassListPage />);
  const section = await screen.findByRole("region", { name: /Classes without a teacher/ });
  expect(within(section).getAllByRole("link")).toHaveLength(1);
  await userEvent.selectOptions(within(section).getByRole("combobox"), "tina");
  expect(assign).toHaveBeenCalledWith("c1", "t1");
  expect(screen.queryByRole("region", { name: /To mark/ })).toBeNull();
});

it("sorts classes by a figure, keeping classes without one last", async () => {
  mockAdmin([
    { ...summary(), teacher: null },
    { ...MATHS, teacher: null },
    { ...summary({ id: "c3", name: "Physics", average: 90 }), teacher: null },
  ]);
  render(<ClassListPage />);
  const sort = await screen.findByRole("button", { name: "Average score" });
  await userEvent.click(sort);
  expect(rowNames()).toEqual(["Physics", "Maths", "IPMS"]);
  await userEvent.click(sort);
  expect(rowNames()).toEqual(["Maths", "Physics", "IPMS"]);
  expect(screen.getByRole("columnheader", { name: "Average score" })).toHaveAttribute(
    "aria-sort",
    "ascending",
  );
});

it("labels a student's classes and keeps those they are not in closed", async () => {
  mockList(null);
  const mine: MyClass[] = [
    { id: "c1", name: "Safety", priority: "required", member: true, finished: true },
    { id: "c2", name: "Python", priority: "recommended", member: false, finished: false },
    { id: "c3", name: "Art", priority: "none", member: true, finished: true },
  ];
  vi.spyOn(classroom, "myClasses").mockResolvedValue({ classes: mine });
  render(<ClassListPage />);
  expect(await screen.findByRole("link", { name: "Safety" })).toHaveAttribute(
    "href",
    "/classes/c1",
  );
  expect(screen.getByText("Required class")).toBeVisible();
  expect(screen.getAllByText("Finished")).toHaveLength(1);
  expect(screen.getByText("Recommended class")).toBeVisible();
  expect(screen.getByText("Python")).toBeVisible();
  expect(screen.queryByRole("link", { name: "Python" })).toBeNull();
  expect(screen.getAllByText("Ask an admin to add you to this class.")).toHaveLength(1);
});
