import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { classroom, type Quiz } from "@/features/classroom/api";
import QuizPage from "@/features/classroom/components/QuizPage";

vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

const quiz: Quiz = {
  id: "q1",
  class_id: "c1",
  title: "Sums",
  due_on: null,
  can_manage: false,
  questions: [
    { type: "choice", prompt: "1+1", options: ["1", "2"], points: 2 },
    { type: "written", prompt: "Why", points: 5 },
  ],
  submission: null,
};

it("submits answers in question order, then shows the pending result read-only", async () => {
  const get = vi.spyOn(classroom, "getQuiz").mockResolvedValue(quiz);
  const submit = vi.spyOn(classroom, "submit").mockImplementation(async () => {
    get.mockResolvedValue({
      ...quiz,
      submission: {
        id: "s1",
        status: "pending",
        score: 2,
        max_score: 7,
        answers: [1, "because"],
      },
    });
    return { id: "s1", status: "pending", score: 2, max_score: 7 };
  });
  const user = userEvent.setup();
  render(<QuizPage quizId="q1" />);

  await user.click(await screen.findByRole("radio", { name: "2" }));
  await user.type(screen.getByRole("textbox", { name: "Why" }), "because");
  await user.click(screen.getByRole("button", { name: "Submit quiz" }));

  expect(submit).toHaveBeenCalledWith("q1", [1, "because"]);
  await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("2/7"));
  expect(screen.getByRole("status")).toHaveTextContent("Waiting for grading");
  expect(screen.getByRole("textbox", { name: "Why" })).toBeDisabled();
  expect(screen.queryByRole("button", { name: "Submit quiz" })).toBeNull();
});

it("shows a refusal from the server", async () => {
  vi.spyOn(classroom, "getQuiz").mockRejectedValue(new Error("You are not in this class"));
  render(<QuizPage quizId="q1" />);
  expect(await screen.findByRole("alert")).toHaveTextContent("You are not in this class");
});

it("lets the teacher change the due date and shows how each question went", async () => {
  vi.spyOn(classroom, "bank").mockResolvedValue({ questions: [] });
  vi.spyOn(classroom, "getQuiz").mockResolvedValue({
    ...quiz,
    can_manage: true,
    submissions: 2,
    due_on: "2027-01-10",
    average: 40,
    question_averages: [80, null],
  });
  const save = vi.spyOn(classroom, "setQuizDueDate").mockResolvedValue({});
  const user = userEvent.setup();
  render(<QuizPage quizId="q1" />);

  const date = await screen.findByLabelText("Due date");
  expect(date).toHaveValue("2027-01-10");
  expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
  // The quiz average and the one graded question; the other has none yet.
  expect(screen.getAllByText(/Average score/)).toHaveLength(2);

  await user.clear(date);
  await user.click(screen.getByRole("button", { name: "Save" }));
  expect(save).toHaveBeenCalledWith("q1", null);
});
