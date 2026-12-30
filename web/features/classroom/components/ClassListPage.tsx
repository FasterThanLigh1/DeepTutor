"use client";

import { Award } from "lucide-react";
import Link from "next/link";
import { useTranslation } from "react-i18next";
import { StatusChip } from "@/shared/ui/StatusChip";
import { classroom, type MyClass, type Progress } from "../api";
import AdminOverview from "./AdminOverview";
import CreateClassForm from "./CreateClassForm";
import { CARD, MUTED, PRIORITY_LABELS, Page, Score, useLoad } from "./shared";
import TeacherDashboard from "./TeacherDashboard";

async function load() {
  const list = await classroom.classes();
  const isAdmin = list.dashboard === "admin";
  const isTeacher = list.dashboard === "teacher";
  const isStudent = !list.dashboard;
  const [mine, progress] = await Promise.all([
    isStudent ? classroom.myClasses() : null,
    isStudent ? classroom.progress() : null,
  ]);
  return {
    ...list,
    mine: mine?.classes ?? [],
    overview: isAdmin ? await classroom.schoolOverview() : null,
    board: isTeacher ? await classroom.teacherBoard() : null,
    progress: progress?.classes ?? [],
  };
}

export default function ClassListPage() {
  const { t } = useTranslation();
  const { data, error, busy, act } = useLoad(load);

  return (
    <Page error={error} wide={Boolean(data?.dashboard)}>
      <div className="flex items-center gap-2">
        <h1 className="flex-1 text-xl font-semibold">{t("Classes")}</h1>
        <Link href="/classes/certificates" className="flex items-center gap-1.5 text-sm underline">
          <Award aria-hidden size={16} />
          {t("Certificates")}
        </Link>
      </div>
      {!data && !error && <p className={MUTED}>{t("Loading...")}</p>}
      {data?.can_create && (
        <CreateClassForm
          busy={busy}
          onCreate={(name) => act(() => classroom.createClass(name))}
        />
      )}
      {data &&
        ((data.dashboard ? data.classes : data.mine).length === 0 ? (
          <p className={MUTED}>{t(emptyMessage(data))}</p>
        ) : data.overview ? (
          <AdminOverview
            overview={data.overview}
            busy={busy}
            onAssign={(classId, teacherId) => act(() => classroom.setTeacher(classId, teacherId))}
          />
        ) : data.board ? (
          <TeacherDashboard board={data.board} />
        ) : (
          <StudentClasses classes={data.mine} progress={data.progress} />
        ))}
    </Page>
  );
}

function emptyMessage(list: { can_create: boolean; dashboard: string | null }) {
  if (list.can_create) return "No classes yet.";
  return list.dashboard
    ? "No classes yet. Ask an admin to assign you one."
    : "No classes yet. Ask an admin to add you to one.";
}

function StudentClasses({
  classes,
  progress,
}: {
  classes: MyClass[];
  progress: Progress[];
}) {
  const { t } = useTranslation();
  return classes.map((item) => {
    const mine = progress.find((row) => row.class_id === item.id);
    return (
      <section key={item.id} className={CARD}>
        <div className="flex flex-wrap items-center gap-2">
          {item.member ? (
            <Link href={`/classes/${item.id}`} className="font-medium hover:underline">
              {item.name}
            </Link>
          ) : (
            <span className="font-medium">{item.name}</span>
          )}
          {item.priority !== "none" && (
            <StatusChip tone={item.priority === "required" ? "info" : "neutral"}>
              {t(PRIORITY_LABELS[item.priority])}
            </StatusChip>
          )}
          {item.priority !== "none" && item.finished && (
            <StatusChip tone="success">{t("Finished")}</StatusChip>
          )}
        </div>
        {!item.member && <p className={MUTED}>{t("Ask an admin to add you to this class.")}</p>}
        {mine && (
          <>
            <p className={MUTED}>{t("Completion {{percent}}%", { percent: mine.completion })}</p>
            <ul className="space-y-1 text-sm">
              {mine.grades.map((grade) => (
                <li key={grade.quiz_id}>
                  <Link href={`/classes/quizzes/${grade.quiz_id}`}>{grade.title}</Link>{" "}
                  <Score result={grade} />
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    );
  });
}
