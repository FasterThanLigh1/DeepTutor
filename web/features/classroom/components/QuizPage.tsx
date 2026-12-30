"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import Button from "@/shared/ui/Button";
import { classroom, type Quiz } from "../api";
import { QuizEditor } from "./QuestionEditor";
import { CARD, DueDate, FIELD, MUTED, Page, Score, useLoad } from "./shared";

async function fetchQuiz(quizId: string) {
  const quiz = await classroom.getQuiz(quizId);
  const bank = quiz.can_manage ? (await classroom.bank(quiz.class_id)).questions : [];
  return { quiz, bank };
}

export default function QuizPage({ quizId }: { quizId: string }) {
  const { t } = useTranslation();
  const load = useCallback(() => fetchQuiz(quizId), [quizId]);
  const { data, error, busy, act } = useLoad(load);
  const [editing, setEditing] = useState(false);

  if (!data) {
    return (
      <Page error={error}>{!error && <p className={MUTED}>{t("Loading...")}</p>}</Page>
    );
  }
  const { quiz, bank } = data;

  return (
    <Page error={error}>
      <Link href={`/classes/${quiz.class_id}`} className={MUTED}>
        ← {t("Back to class")}
      </Link>
      <h1 className="text-xl font-semibold">{quiz.title}</h1>
      {quiz.can_manage ? (
        <DueDateForm
          key={quiz.due_on}
          saved={quiz.due_on ?? ""}
          busy={busy}
          onSave={(dueOn) => act(() => classroom.setQuizDueDate(quizId, dueOn))}
        />
      ) : (
        quiz.due_on && <DueDate day={quiz.due_on} open={!quiz.submission} />
      )}
      {!quiz.can_manage ? (
        <TakeQuiz quiz={quiz} busy={busy} onSubmit={(a) => act(() => classroom.submit(quizId, a))} />
      ) : editing ? (
        <QuizEditor
          initial={quiz}
          bank={bank}
          busy={busy}
          onCancel={() => setEditing(false)}
          onSave={async (title, questions) => {
            if (await act(() => classroom.updateQuiz(quizId, title, questions))) {
              setEditing(false);
            }
          }}
        />
      ) : (
        <>
          {quiz.submissions ? (
            <p className={MUTED}>{t("A quiz with submissions cannot be edited.")}</p>
          ) : (
            <Button size="sm" onClick={() => setEditing(true)}>
              {t("Edit quiz")}
            </Button>
          )}
          {quiz.average != null && (
            <p className="font-medium">
              {t("Average score {{percent}}%", { percent: quiz.average })}
            </p>
          )}
          {quiz.questions.map((question, index) => (
            <section key={index} className={CARD}>
              <p>{question.prompt}</p>
              <ul className="list-disc pl-5 text-sm">
                {question.options?.map((option, i) => (
                  <li key={i}>
                    {option}
                    {question.answer === i && ` ✓ ${t("Correct")}`}
                  </li>
                ))}
              </ul>
              <p className={MUTED}>
                {t("Points")} {question.points}
                {quiz.question_averages?.[index] != null &&
                  ` · ${t("Average score {{percent}}%", { percent: quiz.question_averages[index] })}`}
              </p>
            </section>
          ))}
        </>
      )}
    </Page>
  );
}

function DueDateForm({
  saved,
  busy,
  onSave,
}: {
  saved: string;
  busy: boolean;
  onSave: (dueOn: string | null) => void;
}) {
  const { t } = useTranslation();
  const [day, setDay] = useState(saved);
  return (
    <form
      className="flex flex-wrap items-center gap-2 text-sm"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(day || null);
      }}
    >
      <label className="flex items-center gap-2">
        {t("Due date")}
        <input
          type="date"
          className={FIELD}
          value={day}
          onChange={(e) => setDay(e.target.value)}
        />
      </label>
      {day !== saved && (
        <Button type="submit" variant="secondary" size="sm" loading={busy}>
          {t("Save")}
        </Button>
      )}
    </form>
  );
}

function TakeQuiz({
  quiz,
  busy,
  onSubmit,
}: {
  quiz: Quiz;
  busy: boolean;
  onSubmit: (answers: (number | string)[]) => void;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<Record<number, number | string>>({});
  const done = quiz.submission;
  const answers = done?.answers ?? draft;

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(quiz.questions.map((_, index) => draft[index] ?? ""));
      }}
    >
      {done && (
        <p role="status" className="font-medium">
          {t("Your score")} <Score result={done} />
        </p>
      )}
      {quiz.questions.map((question, index) => (
        <fieldset key={index} disabled={done !== null} className={CARD}>
          <legend className="px-1 font-medium">
            {index + 1}. {question.prompt}
          </legend>
          <p className={MUTED}>
            {t("Points")} {question.points}
          </p>
          {question.type === "choice" ? (
            question.options?.map((option, i) => (
              <label key={i} className="flex items-center gap-2 text-sm">
                <input
                  type="radio"
                  required
                  name={`question-${index}`}
                  checked={answers[index] === i}
                  onChange={() => setDraft((all) => ({ ...all, [index]: i }))}
                />
                {option}
              </label>
            ))
          ) : (
            <textarea
              aria-label={question.prompt}
              className={`${FIELD} w-full`}
              rows={4}
              value={answers[index] ?? ""}
              onChange={(e) => setDraft((all) => ({ ...all, [index]: e.target.value }))}
            />
          )}
        </fieldset>
      ))}
      {!done && (
        <>
          <p className={MUTED}>{t("You can submit only once.")}</p>
          <Button type="submit" loading={busy}>
            {t("Submit quiz")}
          </Button>
        </>
      )}
    </form>
  );
}
