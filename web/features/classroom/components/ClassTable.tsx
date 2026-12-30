"use client";

import { ArrowDown, ArrowUp } from "lucide-react";
import Link from "next/link";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import type { SchoolOverview, ClassSummary } from "../api";
import { FOCUS_RING, classHref, studentLabel } from "./shared";

type Row = ClassSummary & Partial<Pick<SchoolOverview["classes"][number], "teacher">>;
type Column = { label: string; value: (row: Row) => number | null; show: (row: Row) => string; wide?: boolean };
type Sort = { column: number; descending: boolean };

const NONE = "–";
const percent = (value: number | null) => (value === null ? NONE : `${value}%`);
const completion = (row: Row) =>
  row.expected ? Math.round((100 * row.submitted) / row.expected) : null;

/** `wide` columns need room; a phone shows them in one line under the name. */
const COLUMNS: Column[] = [
  { label: "Students", value: (row) => row.students, show: (row) => `${row.students}`, wide: true },
  {
    label: "Submissions",
    value: (row) => row.submitted,
    show: (row) => `${row.submitted}/${row.expected}`,
    wide: true,
  },
  { label: "To mark", value: (row) => row.to_mark, show: (row) => `${row.to_mark}`, wide: true },
  { label: "Overdue", value: (row) => row.overdue, show: (row) => `${row.overdue}`, wide: true },
  { label: "Completion", value: completion, show: (row) => percent(completion(row)) },
  { label: "Average score", value: (row) => row.average, show: (row) => percent(row.average) },
];

/** Rows without a figure stay last in both directions. */
function sortRows(rows: Row[], sort: Sort | null): Row[] {
  if (!sort) return rows;
  const { value } = COLUMNS[sort.column];
  return [...rows].sort((a, b) => {
    const [left, right] = [value(a), value(b)];
    if (left === null || right === null) return Number(left === null) - Number(right === null);
    return sort.descending ? right - left : left - right;
  });
}

export default function ClassTable({
  classes,
  showTeachers = false,
}: {
  classes: Row[];
  showTeachers?: boolean;
}) {
  const { t } = useTranslation();
  const headingId = useId();
  const [sort, setSort] = useState<Sort | null>(null);
  const cell = (column: Column) =>
    `py-2.5 pl-3 pr-2 text-right tabular-nums ${column.wide ? "hidden md:table-cell" : ""}`;

  return (
    <section aria-labelledby={headingId}>
      <h2 id={headingId} className="mb-2 font-medium">
        {t("All classes")}
      </h2>
      <table className="w-full border-y border-[var(--border)] text-sm">
        <thead className="text-left text-xs text-[var(--muted-foreground)]">
          <tr>
            <th scope="col" className="px-2 py-2 font-medium">
              {t("Class name")}
            </th>
            {showTeachers && (
              <th scope="col" className="hidden px-2 py-2 font-medium md:table-cell">
                {t("Teacher")}
              </th>
            )}
            {COLUMNS.map((column, index) => {
              const active = sort?.column === index;
              const Arrow = sort?.descending ? ArrowDown : ArrowUp;
              return (
                <th
                  key={column.label}
                  scope="col"
                  aria-sort={active ? (sort.descending ? "descending" : "ascending") : undefined}
                  className={`${cell(column)} font-medium`}
                >
                  <button
                    type="button"
                    onClick={() =>
                      setSort({ column: index, descending: active ? !sort.descending : true })
                    }
                    className={`inline-flex items-center gap-1 rounded text-right hover:text-[var(--foreground)] ${FOCUS_RING} ${active ? "text-[var(--foreground)]" : ""}`}
                  >
                    {active && <Arrow aria-hidden size={12} />}
                    {t(column.label)}
                  </button>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border)] border-t border-[var(--border)]">
          {sortRows(classes, sort).map((row) => {
            const teacher = row.teacher ? studentLabel(row.teacher) : t("No teacher");
            const teacherTone = row.teacher ? "" : "text-[var(--destructive)]";
            return (
              <tr key={row.id} className="transition-colors hover:bg-[var(--muted)]">
                <td className="px-2 py-2.5">
                  <Link
                    href={classHref(row.id)}
                    className={`break-words rounded font-medium hover:underline ${FOCUS_RING}`}
                  >
                    {row.name}
                  </Link>
                  <div className="text-xs text-[var(--muted-foreground)] md:hidden">
                    {showTeachers && <span className={`block ${teacherTone}`}>{teacher}</span>}
                    {COLUMNS.filter((column) => column.wide)
                      .map((column) => `${t(column.label)} ${column.show(row)}`)
                      .join(" · ")}
                  </div>
                </td>
                {showTeachers && (
                  <td className={`hidden px-2 py-2.5 md:table-cell ${teacherTone}`}>{teacher}</td>
                )}
                {COLUMNS.map((column) => (
                  <td key={column.label} className={cell(column)}>
                    {column.show(row)}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
