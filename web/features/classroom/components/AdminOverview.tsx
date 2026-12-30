"use client";

import Link from "next/link";
import { useId } from "react";
import { useTranslation } from "react-i18next";
import type { SchoolOverview } from "../api";
import ClassTable from "./ClassTable";
import { FIELD, FOCUS_RING, MUTED, classHref, studentLabel } from "./shared";

type Assign = (classId: string, teacherId: string) => Promise<unknown>;

export default function AdminOverview({
  overview,
  busy,
  onAssign,
}: {
  overview: SchoolOverview;
  busy: boolean;
  onAssign: Assign;
}) {
  const { t } = useTranslation();
  const totals = [
    { label: t("Classes"), value: overview.classes.length },
    { label: t("Teachers"), value: overview.teachers.length },
    { label: t("Students"), value: overview.students },
  ];
  const unassigned = overview.classes.filter((item) => !item.teacher);
  return (
    <div className="space-y-10 pt-2">
      <dl className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
        {totals.map(({ label, value }) => (
          <div key={label} className="flex gap-1.5">
            <dt className="text-[var(--muted-foreground)]">{label}</dt>
            <dd className="font-medium tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      {unassigned.length > 0 && (
        <UnassignedClasses
          classes={unassigned}
          teachers={overview.teachers}
          busy={busy}
          onAssign={onAssign}
        />
      )}
      <ClassTable classes={overview.classes} showTeachers />
    </div>
  );
}

function UnassignedClasses({
  classes,
  teachers,
  busy,
  onAssign,
}: {
  classes: SchoolOverview["classes"];
  teachers: SchoolOverview["teachers"];
  busy: boolean;
  onAssign: Assign;
}) {
  const { t } = useTranslation();
  const headingId = useId();
  return (
    <section aria-labelledby={headingId}>
      <h2 id={headingId} className="mb-2 font-medium">
        {t("Classes without a teacher")}
        <span className="ml-2 font-normal tabular-nums text-[var(--muted-foreground)]">
          {classes.length}
        </span>
      </h2>
      {teachers.length === 0 && (
        <p className={`${MUTED} mb-2`}>
          <Link href="/admin/users" className={`rounded underline ${FOCUS_RING}`}>
            {t("No teacher accounts yet. Give an account the Teacher role in user management first.")}
          </Link>
        </p>
      )}
      <ul className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
        {classes.map((item) => (
          <li key={item.id} className="flex flex-wrap items-center gap-2 px-2 py-2">
            <Link
              href={classHref(item.id)}
              className={`min-w-0 flex-1 break-words rounded text-sm font-medium hover:underline ${FOCUS_RING}`}
            >
              {item.name}
            </Link>
            {teachers.length > 0 && (
              <select
                aria-label={`${t("Teacher")}: ${item.name}`}
                className={`${FIELD} max-w-full`}
                disabled={busy}
                value=""
                onChange={(event) => void onAssign(item.id, event.target.value)}
              >
                <option value="" disabled>
                  {t("Choose a teacher")}
                </option>
                {teachers.map((teacher) => (
                  <option key={teacher.id} value={teacher.id}>
                    {studentLabel(teacher)}
                  </option>
                ))}
              </select>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
