import { apiFetch, apiUrl } from "@/lib/api";

export type Question = {
  id?: string;
  type: "choice" | "written";
  prompt: string;
  options?: string[];
  /** Correct option index; only ever sent to whoever manages the class. */
  answer?: number;
  points: number;
};

export type Result = {
  id: string;
  status: "graded" | "pending";
  score: number;
  max_score: number;
};

export type Grade = Result & {
  quiz_id: string;
  title: string;
  written?: {
    index: number;
    prompt: string;
    answer: string;
    max_points: number;
    points: number | null;
  }[];
};

/** An account as a teacher or admin sees it. */
export type Person = { id: string; username: string; full_name?: string };

export type Priority = "none" | "recommended" | "required";

export type ClassDetail = {
  id: string;
  name: string;
  can_manage: boolean;
  /** Admins only: rename or delete the class, and choose its teacher. */
  can_administer: boolean;
  /** Account id of the assigned teacher; only sent to whoever manages the class. */
  teacher?: string | null;
  /** Only sent to admins. */
  priority?: Priority;
  /** The jobs the priority applies to; empty means every student. Only sent to admins. */
  jobs?: string[];
  knowledge_bases: string[];
  quizzes: {
    id: string;
    title: string;
    /** Last day to submit, YYYY-MM-DD. */
    due_on: string | null;
    submitted: boolean;
    submissions?: number;
  }[];
  students?: Person[];
};

export type GuidelineStep = {
  type: "step";
  id: string;
  number: number;
  title: string;
  /** Details written below the step. */
  markdown: string;
};

export type Guideline = {
  content: string;
  blocks: (GuidelineStep | { type: "text"; markdown: string })[];
  /** Ids of the steps the signed-in student ticked. */
  done: string[];
  /** Everyone's progress; only sent to whoever manages the class. */
  students?: {
    student: string;
    username: string;
    full_name?: string;
    done: number;
    next: string | null;
  }[];
};

export type Quiz = {
  id: string;
  class_id: string;
  title: string;
  /** Last day to submit, YYYY-MM-DD. */
  due_on: string | null;
  can_manage: boolean;
  submissions?: number;
  /** Percent, for whoever manages the class; null until something is graded. */
  average?: number | null;
  /** The same for each question, in question order. */
  question_averages?: (number | null)[];
  questions: Question[];
  submission: (Result & { answers: (number | string)[] }) | null;
};

/** A class the student is in, or one marked for their job. */
export type MyClass = {
  id: string;
  name: string;
  priority: Priority;
  member: boolean;
  /** Every quiz is submitted and graded. */
  finished: boolean;
};

export type Progress = {
  class_id: string;
  class_name: string;
  completion: number;
  grades: Grade[];
};

export type Certificate = {
  id: string;
  code: string;
  class_id: string;
  class_name: string;
  student: string;
  full_name: string;
  program: string;
  level: string;
  /** YYYY-MM-DD */
  issued_on: string;
  issued_by: string;
  can_delete: boolean;
};

export type CertificateFields = { full_name: string; program: string; level: string };

export type StudentGrades = {
  student: string;
  username: string;
  full_name?: string;
  completion: number;
  grades: Grade[];
  /** Has submitted every quiz of the class and all of them are graded. */
  eligible: boolean;
  certificate_id: string | null;
};

type StudentInClass = Omit<Person, "id"> & {
  student: string;
  class_id: string;
  class_name: string;
};

export type ClassSummary = {
  id: string;
  name: string;
  students: number;
  submitted: number;
  expected: number;
  /** Percent; null until something is graded. */
  average: number | null;
  /** Submissions waiting for a grade. */
  to_mark: number;
  /** Students with an overdue quiz. */
  overdue: number;
};

export type QuizResult = {
  class_id: string;
  class_name: string;
  quiz_id: string;
  quiz_title: string;
  submitted: number;
  average: number | null;
  hardest: { prompt: string; average: number } | null;
};

/** Open work and results across the classes of the signed-in teacher. */
export type TeacherBoard = {
  classes: ClassSummary[];
  /** Oldest first. */
  to_mark: (StudentInClass & { submission_id: string; quiz_title: string })[];
  /** Most overdue quizzes first. */
  overdue: (StudentInClass & { quiz_titles: string[] })[];
  certificates_due: StudentInClass[];
  quiz_results: QuizResult[];
};

export type SchoolOverview = {
  classes: (ClassSummary & { teacher: Omit<Person, "id"> | null })[];
  students: number;
  teachers: Person[];
};

export type Notification = {
  id: string;
  kind:
    | "student_added"
    | "teacher_assigned"
    | "certificate_issued"
    | "answers_to_mark"
    | "quiz_graded";
  class_id: string;
  class_name: string;
  /** ISO 8601, UTC */
  created_at: string;
  read: boolean;
  /** Set when the notice is about a submission. */
  submission_id?: string | null;
  quiz_id?: string | null;
  quiz_title?: string | null;
};

async function request<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  const res = await apiFetch(apiUrl(`/api/classroom${path}`), {
    method,
    ...(body === undefined
      ? {}
      : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(typeof data.detail === "string" ? data.detail : `HTTP ${res.status}`);
  }
  return data as T;
}

const id = encodeURIComponent;

export const classroom = {
  classes: () =>
    request<{
      classes: { id: string; name: string }[];
      can_create: boolean;
      dashboard: "admin" | "teacher" | null;
    }>("/classes"),
  teacherBoard: () => request<TeacherBoard>("/dashboard"),
  schoolOverview: () => request<SchoolOverview>("/overview"),
  createClass: (name: string) => request("/classes", "POST", { name }),
  getClass: (classId: string) => request<ClassDetail>(`/classes/${id(classId)}`),
  renameClass: (classId: string, name: string) =>
    request(`/classes/${id(classId)}`, "PATCH", { name }),
  deleteClass: (classId: string) => request(`/classes/${id(classId)}`, "DELETE"),
  students: () => request<{ students: Person[] }>("/students"),
  addStudent: (classId: string, studentId: string) =>
    request(`/classes/${id(classId)}/students`, "POST", { student_id: studentId }),
  removeStudent: (classId: string, studentId: string) =>
    request(`/classes/${id(classId)}/students/${id(studentId)}`, "DELETE"),
  teachers: () => request<{ teachers: { id: string; username: string }[] }>("/teachers"),
  setTeacher: (classId: string, teacherId: string | null) =>
    request(`/classes/${id(classId)}/teacher`, "PUT", { teacher_id: teacherId }),
  jobs: () => request<{ jobs: string[] }>("/jobs"),
  setPriority: (classId: string, priority: Priority, jobs: string[]) =>
    request(`/classes/${id(classId)}/priority`, "PUT", { priority, jobs }),
  shareableKbs: () => request<{ names: string[] }>("/knowledge-bases"),
  setKbs: (classId: string, names: string[]) =>
    request(`/classes/${id(classId)}/knowledge-bases`, "PUT", { names }),
  guideline: (classId: string) => request<Guideline>(`/classes/${id(classId)}/guideline`),
  setGuideline: (classId: string, content: string) =>
    request(`/classes/${id(classId)}/guideline`, "PUT", { content }),
  tickGuidelineStep: (classId: string, stepId: string, done: boolean) =>
    request(`/classes/${id(classId)}/guideline/steps/${id(stepId)}`, "PUT", { done }),
  createQuiz: (classId: string, title: string, questions: Question[], dueOn: string | null) =>
    request(`/classes/${id(classId)}/quizzes`, "POST", { title, questions, due_on: dueOn }),
  setQuizDueDate: (quizId: string, dueOn: string | null) =>
    request(`/quizzes/${id(quizId)}/due-date`, "PUT", { due_on: dueOn }),
  getQuiz: (quizId: string) => request<Quiz>(`/quizzes/${id(quizId)}`),
  updateQuiz: (quizId: string, title: string, questions: Question[]) =>
    request(`/quizzes/${id(quizId)}`, "PUT", { title, questions }),
  deleteQuiz: (quizId: string) => request(`/quizzes/${id(quizId)}`, "DELETE"),
  submit: (quizId: string, answers: (number | string)[]) =>
    request<Result>(`/quizzes/${id(quizId)}/submission`, "POST", { answers }),
  grade: (submissionId: string, grades: Record<number, number>) =>
    request(`/submissions/${id(submissionId)}/grades`, "PUT", { grades }),
  /** Required classes first, then recommended ones. */
  myClasses: () => request<{ classes: MyClass[] }>("/my/classes"),
  progress: () => request<{ classes: Progress[] }>("/my/progress"),
  grades: (classId: string) =>
    request<{ students: StudentGrades[] }>(`/classes/${id(classId)}/grades`),
  certificates: () => request<{ certificates: Certificate[] }>("/certificates"),
  issueCertificate: (classId: string, studentId: string, fields: CertificateFields) =>
    request(`/classes/${id(classId)}/certificates`, "POST", { student_id: studentId, ...fields }),
  deleteCertificate: (certificateId: string) =>
    request(`/certificates/${id(certificateId)}`, "DELETE"),
  downloadCertificate: async (certificateId: string, code: string) => {
    const res = await apiFetch(apiUrl(`/api/classroom/certificates/${id(certificateId)}/pdf`));
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(typeof data.detail === "string" ? data.detail : `HTTP ${res.status}`);
    }
    const url = URL.createObjectURL(await res.blob());
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${code}.pdf`;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
  notifications: () => request<{ items: Notification[]; unread: number }>("/notifications"),
  markNotificationRead: (notificationId: string) =>
    request(`/notifications/${id(notificationId)}/read`, "POST"),
  markAllNotificationsRead: () => request("/notifications/read-all", "POST"),
  bank: (classId: string) => request<{ questions: Question[] }>(`/classes/${id(classId)}/bank`),
  addBankQuestion: (classId: string, question: Question) =>
    request(`/classes/${id(classId)}/bank`, "POST", question),
  deleteBankQuestion: (questionId: string) => request(`/bank/${id(questionId)}`, "DELETE"),
};
