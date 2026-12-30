"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import Button from "@/shared/ui/Button";
import { classroom, type ClassDetail, type Grade, type Person, type Question } from "../api";
import CertificateForm from "./CertificateForm";
import GuidelineSection from "./GuidelineSection";
import PrioritySection from "./PrioritySection";
import { QuestionFields, QuizEditor, emptyQuestion } from "./QuestionEditor";
import {
  CARD,
  DueDate,
  FIELD,
  MUTED,
  Page,
  Score,
  studentAnchor,
  studentLabel,
  submissionAnchor,
  useLinkTarget,
  useLoad,
} from "./shared";

type Act = (action: () => Promise<unknown>) => Promise<boolean>;

async function fetchClass(classId: string) {
  const detail = await classroom.getClass(classId);
  const manage = detail.can_manage;
  const [guideline, bank, grades, accounts, kbs, teachers, jobs] = await Promise.all([
    classroom.guideline(classId),
    classroom.bank(classId),
    manage ? classroom.grades(classId) : null,
    manage ? classroom.students() : null,
    manage ? classroom.shareableKbs() : null,
    detail.can_administer ? classroom.teachers() : null,
    detail.can_administer ? classroom.jobs() : null,
  ]);
  return {
    detail,
    guideline,
    bank: bank.questions,
    grades: grades?.students ?? [],
    accounts: accounts?.students ?? [],
    shareable: kbs?.names ?? [],
    teachers: teachers?.teachers ?? [],
    jobs: jobs?.jobs ?? [],
  };
}

export default function ClassPage({ classId }: { classId: string }) {
  const { t } = useTranslation();
  const router = useRouter();
  const load = useCallback(() => fetchClass(classId), [classId]);
  const { data, error, busy, act, reload } = useLoad(load);
  const [creating, setCreating] = useState(false);
  const [rename, setRename] = useState<string | null>(null);
  const [doomed, setDoomed] = useState<{ quizId?: string; title: string } | null>(null);

  if (!data) {
    return (
      <Page error={error}>{!error && <p className={MUTED}>{t("Loading...")}</p>}</Page>
    );
  }
  const { detail, guideline, bank, grades, accounts, shareable, teachers, jobs } = data;
  const manage = detail.can_manage;

  const confirmDelete = async () => {
    if (!doomed) return;
    if (doomed.quizId) {
      const quizId = doomed.quizId;
      await act(() => classroom.deleteQuiz(quizId));
    } else {
      try {
        await classroom.deleteClass(classId);
        router.push("/classes");
      } catch (e) {
        await act(() => Promise.reject(e));
      }
    }
    setDoomed(null);
  };

  return (
    <Page error={error}>
      <Link href="/classes" className={MUTED}>
        ← {t("Classes")}
      </Link>
      {rename === null ? (
        <div className="flex items-center gap-2">
          <h1 className="flex-1 text-xl font-semibold">{detail.name}</h1>
          {detail.can_administer && (
            <>
              <Button variant="ghost" size="sm" onClick={() => setRename(detail.name)}>
                {t("Rename")}
              </Button>
              <Button variant="danger" size="sm" onClick={() => setDoomed({ title: detail.name })}>
                {t("Delete class")}
              </Button>
            </>
          )}
        </div>
      ) : (
        <form
          className="flex gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await act(() => classroom.renameClass(classId, rename))) setRename(null);
          }}
        >
          <input
            required
            aria-label={t("Class name")}
            className={`${FIELD} flex-1`}
            value={rename}
            onChange={(e) => setRename(e.target.value)}
          />
          <Button type="submit" size="sm">
            {t("Save")}
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setRename(null)}>
            {t("Cancel")}
          </Button>
        </form>
      )}

      <GuidelineSection
        classId={classId}
        guideline={guideline}
        manage={manage}
        reload={reload}
      />

      <section className={CARD}>
        <h2 className="font-medium">{t("Quizzes")}</h2>
        <ul className="space-y-2 text-sm">
          {detail.quizzes.map((quiz) => (
            <li key={quiz.id} className="flex items-center gap-2">
              <Link href={`/classes/quizzes/${quiz.id}`} className="flex-1 hover:underline">
                {quiz.title}
              </Link>
              {quiz.due_on && <DueDate day={quiz.due_on} open={!manage && !quiz.submitted} />}
              {manage ? (
                <>
                  <span className={MUTED}>
                    {t("Submissions {{total}}", { total: quiz.submissions })}
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setDoomed({ quizId: quiz.id, title: quiz.title })}
                  >
                    {t("Delete")}
                  </Button>
                </>
              ) : (
                <span className={MUTED}>{quiz.submitted ? t("Submitted") : t("To do")}</span>
              )}
            </li>
          ))}
        </ul>
        {detail.quizzes.length === 0 && <p className={MUTED}>{t("No quizzes yet.")}</p>}
        {manage &&
          (creating ? (
            <QuizEditor
              bank={bank}
              busy={busy}
              onCancel={() => setCreating(false)}
              askDueDate
              onSave={async (title, questions, dueOn) => {
                if (await act(() => classroom.createQuiz(classId, title, questions, dueOn))) {
                  setCreating(false);
                }
              }}
            />
          ) : (
            <Button size="sm" onClick={() => setCreating(true)}>
              {t("New quiz")}
            </Button>
          ))}
      </section>

      <QuestionBank classId={classId} manage={manage} bank={bank} busy={busy} act={act} />

      {detail.can_administer && (
        <>
          <PrioritySection classId={classId} detail={detail} jobs={jobs} busy={busy} act={act} />
          <Teacher classId={classId} detail={detail} teachers={teachers} busy={busy} act={act} />
        </>
      )}

      {manage && (
        <Students classId={classId} detail={detail} accounts={accounts} act={act} />
      )}

      <KnowledgeBases
        key={detail.knowledge_bases.join("\n")}
        classId={classId}
        detail={detail}
        shareable={shareable}
        act={act}
      />

      {manage && (
        <section className={CARD}>
          <h2 className="font-medium">{t("Grades")}</h2>
          {grades.map((row) => (
            <StudentGradesRow key={row.student} studentId={row.student}>
              <p className="font-medium">
                {studentLabel(row)} · {t("Completion {{percent}}%", { percent: row.completion })}
              </p>
              {row.certificate_id ? (
                <Link
                  href={`/classes/certificates#${row.certificate_id}`}
                  className="inline-block underline"
                >
                  {t("View certificate")}
                </Link>
              ) : (
                row.eligible && (
                  <CertificateForm
                    classId={classId}
                    studentId={row.student}
                    username={row.username}
                    fullName={row.full_name}
                    className={detail.name}
                    onIssued={reload}
                  />
                )
              )}
              {row.grades.map((grade) => (
                <Grading key={grade.id} grade={grade} act={act} />
              ))}
            </StudentGradesRow>
          ))}
        </section>
      )}

      <ConfirmDialog
        open={doomed !== null}
        tone="danger"
        title={doomed?.quizId ? t("Delete quiz") : t("Delete class")}
        confirmLabel={t("Delete")}
        onConfirm={confirmDelete}
        onCancel={() => setDoomed(null)}
      >
        {doomed?.quizId
          ? t("This also deletes the grades of “{{name}}”. It cannot be undone.", {
              name: doomed.title,
            })
          : t("This also deletes the grades and certificates of “{{name}}”. It cannot be undone.", {
              name: doomed?.title,
            })}
      </ConfirmDialog>
    </Page>
  );
}

function StudentGradesRow({ studentId, children }: { studentId: string; children: ReactNode }) {
  const anchor = studentAnchor(studentId);
  const ref = useLinkTarget<HTMLDivElement>(anchor);
  return (
    <div ref={ref} id={anchor} className="space-y-1 text-sm">
      {children}
    </div>
  );
}

function QuestionBank({
  classId,
  manage,
  bank,
  busy,
  act,
}: {
  classId: string;
  manage: boolean;
  bank: Question[];
  busy: boolean;
  act: Act;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<Question | null>(null);
  return (
    <section className={CARD}>
      <h2 className="font-medium">{t("Question bank")}</h2>
      <ul className="space-y-2 text-sm">
        {bank.map((question) => (
          <li key={question.id} className="flex items-start gap-2">
            <div className="flex-1">
              <p>{question.prompt}</p>
              <ul className={`${MUTED} list-disc pl-5`}>
                {question.options?.map((option, index) => (
                  <li key={index}>
                    {option}
                    {question.answer === index && ` ✓ ${t("Correct")}`}
                  </li>
                ))}
              </ul>
            </div>
            {manage && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => act(() => classroom.deleteBankQuestion(question.id!))}
              >
                {t("Delete")}
              </Button>
            )}
          </li>
        ))}
      </ul>
      {bank.length === 0 && <p className={MUTED}>{t("No questions yet.")}</p>}
      {manage &&
        (draft ? (
          <form
            className="space-y-2"
            onSubmit={async (e) => {
              e.preventDefault();
              if (await act(() => classroom.addBankQuestion(classId, draft))) setDraft(null);
            }}
          >
            <QuestionFields question={draft} name="bank-question" onChange={setDraft} />
            <Button type="submit" size="sm" loading={busy}>
              {t("Save")}
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setDraft(null)}>
              {t("Cancel")}
            </Button>
          </form>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={() => setDraft(emptyQuestion("choice"))}>
              {t("Add multiple-choice question")}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setDraft(emptyQuestion("written"))}
            >
              {t("Add written question")}
            </Button>
          </div>
        ))}
    </section>
  );
}

function Teacher({
  classId,
  detail,
  teachers,
  busy,
  act,
}: {
  classId: string;
  detail: ClassDetail;
  teachers: { id: string; username: string }[];
  busy: boolean;
  act: Act;
}) {
  const { t } = useTranslation();
  return (
    <section className={CARD}>
      <h2 className="font-medium">{t("Teacher")}</h2>
      {teachers.length === 0 ? (
        <p className={MUTED}>
          {t("No teacher accounts yet. Give an account the Teacher role in user management first.")}
        </p>
      ) : (
        <select
          aria-label={t("Teacher")}
          className={`${FIELD} max-w-full`}
          disabled={busy}
          value={detail.teacher ?? ""}
          onChange={(e) => {
            const teacherId = e.target.value || null;
            void act(() => classroom.setTeacher(classId, teacherId));
          }}
        >
          <option value="">{t("No teacher")}</option>
          {teachers.map((account) => (
            <option key={account.id} value={account.id}>
              {account.username}
            </option>
          ))}
        </select>
      )}
    </section>
  );
}

function Students({
  classId,
  detail,
  accounts,
  act,
}: {
  classId: string;
  detail: ClassDetail;
  accounts: Person[];
  act: Act;
}) {
  const { t } = useTranslation();
  const members = detail.students ?? [];
  const others = accounts.filter((a) => !members.some((m) => m.id === a.id));
  return (
    <section className={CARD}>
      <h2 className="font-medium">{t("Students")}</h2>
      <ul className="space-y-1 text-sm">
        {members.map((student) => (
          <li key={student.id} className="flex items-center gap-2">
            <span className="flex-1">{studentLabel(student)}</span>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => act(() => classroom.removeStudent(classId, student.id))}
            >
              {t("Remove")}
            </Button>
          </li>
        ))}
      </ul>
      <select
        aria-label={t("Add student")}
        className={FIELD}
        value=""
        onChange={(e) => {
          const studentId = e.target.value;
          void act(() => classroom.addStudent(classId, studentId));
        }}
      >
        <option value="" disabled>
          {t("Add student")}
        </option>
        {others.map((account) => (
          <option key={account.id} value={account.id}>
            {studentLabel(account)}
          </option>
        ))}
      </select>
    </section>
  );
}

function KnowledgeBases({
  classId,
  detail,
  shareable,
  act,
}: {
  classId: string;
  detail: ClassDetail;
  shareable: string[];
  act: Act;
}) {
  const { t } = useTranslation();
  const [selected, setSelected] = useState(detail.knowledge_bases);
  const names = [...new Set([...detail.knowledge_bases, ...shareable])].sort();
  return (
    <section className={CARD}>
      <h2 className="font-medium">{t("Knowledge bases")}</h2>
      {names.map((name) =>
        detail.can_manage ? (
          <label key={name} className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={selected.includes(name)}
              onChange={(e) =>
                setSelected((all) =>
                  e.target.checked ? [...all, name] : all.filter((n) => n !== name),
                )
              }
            />
            {name}
          </label>
        ) : (
          <p key={name} className="text-sm">
            {name}
          </p>
        ),
      )}
      {names.length === 0 && <p className={MUTED}>{t("No knowledge bases.")}</p>}
      {detail.can_manage && names.length > 0 && (
        <Button size="sm" onClick={() => act(() => classroom.setKbs(classId, selected))}>
          {t("Save")}
        </Button>
      )}
    </section>
  );
}

function Grading({ grade, act }: { grade: Grade; act: Act }) {
  const { t } = useTranslation();
  const [points, setPoints] = useState<Record<number, string>>({});
  const written = grade.written ?? [];
  const anchor = submissionAnchor(grade.id);
  const ref = useLinkTarget<HTMLDetailsElement>(anchor);
  return (
    <details ref={ref} id={anchor}>
      <summary>
        {grade.title} <Score result={grade} />
      </summary>
      {written.length > 0 && (
        <form
          className="space-y-2 py-2"
          onSubmit={(e) => {
            e.preventDefault();
            const entered = Object.entries(points).filter(([, value]) => value !== "");
            void act(() =>
              classroom.grade(
                grade.id,
                Object.fromEntries(entered.map(([index, value]) => [index, Number(value)])),
              ),
            );
          }}
        >
          {written.map((item) => (
            <div key={item.index}>
              <p>{item.prompt}</p>
              <p className="whitespace-pre-wrap text-[var(--muted-foreground)]">{item.answer}</p>
              <label className="flex items-center gap-2">
                {t("Points out of {{max}}", { max: item.max_points })}
                <input
                  type="number"
                  min={0}
                  max={item.max_points}
                  className={`${FIELD} w-24`}
                  value={points[item.index] ?? item.points ?? ""}
                  onChange={(e) =>
                    setPoints((all) => ({ ...all, [item.index]: e.target.value }))
                  }
                />
              </label>
            </div>
          ))}
          <Button type="submit" size="sm">
            {t("Save grades")}
          </Button>
        </form>
      )}
    </details>
  );
}
