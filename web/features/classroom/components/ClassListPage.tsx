"use client";

import { Award } from "lucide-react";
import Link from "next/link";
import { useTranslation } from "react-i18next";
import { classroom, type Progress } from "../api";
import AdminOverview from "./AdminOverview";
import CreateClassForm from "./CreateClassForm";
import { CARD, MUTED, Page, Score, useLoad } from "./shared";
import TeacherDashboard from "./TeacherDashboard";

async function load() {
  const list = await classroom.classes();
  const isAdmin = list.dashboard === "admin";
  const isTeacher = list.dashboard === "teacher";
  return {
    ...list,
    overview: isAdmin ? await classroom.schoolOverview() : null,
    board: isTeacher ? await classroom.teacherBoard() : null,
    progress: list.dashboard ? [] : (await classroom.progress()).classes,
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
        (data.classes.length === 0 ? (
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
          <StudentClasses classes={data.classes} progress={data.progress} />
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
  classes: { id: string; name: string }[];
  progress: Progress[];
}) {
  const { t } = useTranslation();
  return classes.map((item) => {
    const mine = progress.find((row) => row.class_id === item.id);
    return (
      <section key={item.id} className={CARD}>
        <Link href={`/classes/${item.id}`} className="font-medium hover:underline">
          {item.name}
        </Link>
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
