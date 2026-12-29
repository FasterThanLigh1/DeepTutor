"use client";

import { Award } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import Button from "@/shared/ui/Button";
import { classroom } from "../api";
import { CARD, FIELD, MUTED, Page, Score, useLoad } from "./shared";

async function load() {
  const [list, progress] = await Promise.all([classroom.classes(), classroom.progress()]);
  return { ...list, progress: progress.classes };
}

export default function ClassListPage() {
  const { t } = useTranslation();
  const { data, error, busy, act } = useLoad(load);
  const [name, setName] = useState("");

  return (
    <Page error={error}>
      <div className="flex items-center gap-2">
        <h1 className="flex-1 text-xl font-semibold">{t("Classes")}</h1>
        <Link href="/classes/certificates" className="flex items-center gap-1.5 text-sm underline">
          <Award aria-hidden size={16} />
          {t("Certificates")}
        </Link>
      </div>
      {!data && !error && <p className={MUTED}>{t("Loading...")}</p>}
      {data?.can_create && (
        <form
          className="flex gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await act(() => classroom.createClass(name))) setName("");
          }}
        >
          <input
            required
            aria-label={t("Class name")}
            placeholder={t("Class name")}
            className={`${FIELD} flex-1`}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <Button type="submit" size="sm" loading={busy}>
            {t("Create class")}
          </Button>
        </form>
      )}
      {data && data.classes.length === 0 && (
        <p className={MUTED}>
          {data.can_create
            ? t("No classes yet.")
            : t("No classes yet. Ask an admin to add you to one.")}
        </p>
      )}
      {data?.classes.map((item) => {
        const mine = data.progress.find((row) => row.class_id === item.id);
        return (
          <section key={item.id} className={CARD}>
            <Link href={`/classes/${item.id}`} className="font-medium hover:underline">
              {item.name}
            </Link>
            {mine && (
              <>
                <p className={MUTED}>
                  {t("Completion {{percent}}%", { percent: mine.completion })}
                </p>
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
      })}
    </Page>
  );
}
