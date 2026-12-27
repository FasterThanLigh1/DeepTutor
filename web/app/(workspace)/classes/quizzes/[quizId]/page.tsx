"use client";

import { useParams } from "next/navigation";
import QuizPage from "@/features/classroom/components/QuizPage";

export default function Page() {
  return <QuizPage quizId={useParams<{ quizId: string }>().quizId} />;
}
