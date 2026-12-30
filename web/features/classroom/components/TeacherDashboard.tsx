"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { browserStorage } from "@/shared/storage";
import Button from "@/shared/ui/Button";
import type { QuizResult, TeacherBoard } from "../api";
import ClassTable from "./ClassTable";
import {
  FIELD,
  FOCUS_RING,
  MUTED,
  classHref,
  studentAnchor,
  studentLabel,
  submissionAnchor,
} from "./shared";

const FIRST_ROWS = 5;
const FULL_MARKS = 100;
/** Kept for the visit, so going back from marking shows the same class. */
const CLASS_FILTER_KEY = "classroom-dashboard-class";

type Row = { key: string; href: string; title: string; details: string[] };

export default function TeacherDashboard({ board }: { board: TeacherBoard }) {
  const { t } = useTranslation();
  const [chosen, setChosen] = useState(
    () => browserStorage.readRaw("session", CLASS_FILTER_KEY) ?? "",
  );
  const classId = board.classes.some((item) => item.id === chosen) ? chosen : "";
  const inClass = <T extends { class_id: string }>(rows: T[]) =>
    classId ? rows.filter((row) => row.class_id === classId) : rows;
  const studentRow = (item: TeacherBoard["certificates_due"][number], details: string[]): Row => ({
    key: `${item.class_id}/${item.student}`,
    href: classHref(item.class_id, studentAnchor(item.student)),
    title: studentLabel(item),
    details,
  });

  return (
    <div className="space-y-10 pt-4">
      <ClassTable classes={board.classes} />
      {board.classes.length > 1 && (
        <label className="flex flex-wrap items-center gap-2 text-sm">
          {t("Show work for")}
          <select
            className={`${FIELD} max-w-full`}
            value={classId}
            onChange={(event) => {
              setChosen(event.target.value);
              browserStorage.writeRaw("session", CLASS_FILTER_KEY, event.target.value);
            }}
          >
            <option value="">{t("All classes")}</option>
            {board.classes.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <WorkList
        title={t("To mark")}
        empty={t("No answers are waiting for a grade.")}
        rows={inClass(board.to_mark).map((item) => ({
          key: item.submission_id,
          href: classHref(item.class_id, submissionAnchor(item.submission_id)),
          title: studentLabel(item),
          details: [`${item.quiz_title} · ${item.class_name}`],
        }))}
      />
      <div className="grid gap-10 md:grid-cols-2">
        <WorkList
          title={t("Needs attention")}
          empty={t("No student has an overdue quiz.")}
          rows={inClass(board.overdue).map((item) =>
            studentRow(item, [
              t("Overdue: {{quizzes}}", { quizzes: item.quiz_titles.join(", ") }),
              item.class_name,
            ]),
          )}
        />
        <WorkList
          title={t("Ready for a certificate")}
          empty={t("Students appear here once every quiz is submitted and graded.")}
          rows={inClass(board.certificates_due).map((item) => studentRow(item, [item.class_name]))}
        />
      </div>
      <QuizResults results={inClass(board.quiz_results)} />
    </div>
  );
}

function QuizResults({ results }: { results: QuizResult[] }) {
  const { t } = useTranslation();
  const details = (item: QuizResult) => {
    const average =
      item.average === null
        ? t("Waiting for grading")
        : t("Average score {{percent}}%", { percent: item.average });
    const hardest = item.hardest && item.hardest.average < FULL_MARKS ? item.hardest : null;
    return [
      `${average} · ${item.class_name}`,
      ...(hardest
        ? [
            t("Hardest question: {{question}} ({{percent}}%)", {
              question: hardest.prompt,
              percent: hardest.average,
            }),
          ]
        : []),
    ];
  };
  return (
    <WorkList
      title={t("Quiz results")}
      empty={t("Results appear here once students submit a quiz.")}
      rows={results.map((item) => ({
        key: item.quiz_id,
        href: `/classes/quizzes/${encodeURIComponent(item.quiz_id)}`,
        title: item.quiz_title,
        details: details(item),
      }))}
    />
  );
}

function WorkList({ title, empty, rows }: { title: string; empty: string; rows: Row[] }) {
  const { t } = useTranslation();
  const headingId = useId();
  const [expanded, setExpanded] = useState(false);
  const shown = expanded ? rows : rows.slice(0, FIRST_ROWS);
  return (
    <section aria-labelledby={headingId} className="min-w-0">
      <h2 id={headingId} className="mb-2 font-medium">
        {title}
        {rows.length > 0 && (
          <span className="ml-2 font-normal tabular-nums text-[var(--muted-foreground)]">
            {rows.length}
          </span>
        )}
      </h2>
      {rows.length === 0 ? (
        <p className={MUTED}>{empty}</p>
      ) : (
        <ul className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
          {shown.map((row) => (
            <li key={row.key}>
              <Link
                href={row.href}
                className={`block rounded-md px-2 py-2.5 transition-colors hover:bg-[var(--muted)] ${FOCUS_RING}`}
              >
                <span className="block break-words text-sm font-medium">{row.title}</span>
                {row.details.map((detail) => (
                  <span
                    key={detail}
                    className="line-clamp-2 break-words text-xs text-[var(--muted-foreground)]"
                  >
                    {detail}
                  </span>
                ))}
              </Link>
            </li>
          ))}
        </ul>
      )}
      {rows.length > FIRST_ROWS && (
        <Button
          variant="ghost"
          size="sm"
          className="mt-1"
          aria-expanded={expanded}
          aria-label={`${expanded ? t("Show less") : t("Show all")}: ${title}`}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? t("Show less") : t("Show all")}
        </Button>
      )}
    </section>
  );
}
