"use client";

import { useState } from "react";
import { useTranslation } from "react-i18next";
import Button from "@/shared/ui/Button";
import type { Question } from "../api";
import { CARD, FIELD } from "./shared";

export const emptyQuestion = (type: Question["type"]): Question =>
  type === "choice"
    ? { type, prompt: "", options: ["", ""], answer: 0, points: 1 }
    : { type, prompt: "", points: 1 };

export function QuestionFields({
  question,
  name,
  onChange,
}: {
  question: Question;
  /** Unique per question, so radio groups stay separate. */
  name: string;
  onChange: (next: Question) => void;
}) {
  const { t } = useTranslation();
  const options = question.options ?? [];
  return (
    <div className="space-y-2">
      <textarea
        required
        aria-label={t("Question")}
        placeholder={t("Question")}
        className={`${FIELD} w-full`}
        value={question.prompt}
        onChange={(e) => onChange({ ...question, prompt: e.target.value })}
      />
      {question.type === "choice" && (
        <>
          {options.map((option, index) => (
            <div key={index} className="flex items-center gap-2">
              <input
                type="radio"
                name={name}
                aria-label={t("Correct option {{number}}", { number: index + 1 })}
                checked={question.answer === index}
                onChange={() => onChange({ ...question, answer: index })}
              />
              <input
                required
                aria-label={t("Option {{number}}", { number: index + 1 })}
                placeholder={t("Option {{number}}", { number: index + 1 })}
                className={`${FIELD} flex-1`}
                value={option}
                onChange={(e) =>
                  onChange({
                    ...question,
                    options: options.map((o, i) => (i === index ? e.target.value : o)),
                  })
                }
              />
            </div>
          ))}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onChange({ ...question, options: [...options, ""] })}
          >
            {t("Add option")}
          </Button>
        </>
      )}
      <label className="flex items-center gap-2 text-sm">
        {t("Points")}
        <input
          type="number"
          required
          min={1}
          max={1000}
          className={`${FIELD} w-24`}
          value={question.points}
          onChange={(e) => onChange({ ...question, points: Number(e.target.value) })}
        />
      </label>
    </div>
  );
}

export function QuizEditor({
  initial,
  bank,
  busy,
  askDueDate = false,
  onSave,
  onCancel,
}: {
  initial?: { title: string; questions: Question[] };
  bank: Question[];
  busy: boolean;
  /** For a new quiz; an existing one changes its date on its own page. */
  askDueDate?: boolean;
  onSave: (title: string, questions: Question[], dueOn: string | null) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const [title, setTitle] = useState(initial?.title ?? "");
  const [dueOn, setDueOn] = useState("");
  const [questions, setQuestions] = useState<Question[]>(initial?.questions ?? []);
  const add = (question: Question) => setQuestions((all) => [...all, question]);

  return (
    <form
      className={CARD}
      onSubmit={(e) => {
        e.preventDefault();
        onSave(title, questions, dueOn || null);
      }}
    >
      <input
        required
        aria-label={t("Quiz title")}
        placeholder={t("Quiz title")}
        className={`${FIELD} w-full`}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
      />
      {askDueDate && (
        <label className="flex flex-wrap items-center gap-2 text-sm">
          {t("Due date")} {t("(optional)")}
          <input
            type="date"
            className={FIELD}
            value={dueOn}
            onChange={(e) => setDueOn(e.target.value)}
          />
        </label>
      )}
      {questions.map((question, index) => (
        <div key={index} className={CARD}>
          <QuestionFields
            question={question}
            name={`quiz-question-${index}`}
            onChange={(next) =>
              setQuestions((all) => all.map((q, i) => (i === index ? next : q)))
            }
          />
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setQuestions((all) => all.filter((_, i) => i !== index))}
          >
            {t("Remove question")}
          </Button>
        </div>
      ))}
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" size="sm" onClick={() => add(emptyQuestion("choice"))}>
          {t("Add multiple-choice question")}
        </Button>
        <Button variant="secondary" size="sm" onClick={() => add(emptyQuestion("written"))}>
          {t("Add written question")}
        </Button>
        {bank.length > 0 && (
          <select
            aria-label={t("Copy from question bank")}
            className={FIELD}
            value=""
            onChange={(e) => {
              const copy = bank[Number(e.target.value)];
              add({ ...copy, id: undefined });
            }}
          >
            <option value="" disabled>
              {t("Copy from question bank")}
            </option>
            {bank.map((question, index) => (
              <option key={question.id} value={index}>
                {question.prompt}
              </option>
            ))}
          </select>
        )}
      </div>
      <div className="flex gap-2">
        <Button type="submit" size="sm" loading={busy} disabled={questions.length === 0}>
          {t("Save quiz")}
        </Button>
        <Button variant="ghost" size="sm" onClick={onCancel}>
          {t("Cancel")}
        </Button>
      </div>
    </form>
  );
}
