"use client";

import { useParams } from "next/navigation";
import ClassPage from "@/features/classroom/components/ClassPage";

export default function Page() {
  return <ClassPage classId={useParams<{ classId: string }>().classId} />;
}
