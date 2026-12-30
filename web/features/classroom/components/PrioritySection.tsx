"use client";

import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import Button from "@/shared/ui/Button";
import { classroom, type ClassDetail, type Priority } from "../api";
import { CARD, FIELD, MUTED, PRIORITY_LABELS } from "./shared";

const PRIORITIES: Priority[] = ["none", "recommended", "required"];

const sameJobs = (a: string[], b: string[]) =>
  a.length === b.length && a.every((job) => b.includes(job));

/** The marked jobs, then those on accounts that differ by more than letter case. */
function jobChoices(marked: string[], onAccounts: string[]): string[] {
  const known = new Set(marked.map((job) => job.toLowerCase()));
  return [...marked, ...onAccounts.filter((job) => !known.has(job.toLowerCase()))].sort();
}

export default function PrioritySection({
  classId,
  detail,
  jobs,
  busy,
  act,
}: {
  classId: string;
  detail: ClassDetail;
  jobs: string[];
  busy: boolean;
  act: (action: () => Promise<unknown>) => Promise<boolean>;
}) {
  const { t } = useTranslation();
  const audienceName = useId();
  const savedPriority = detail.priority ?? "none";
  const savedJobs = detail.jobs ?? [];
  const [priority, setPriority] = useState(savedPriority);
  const [everyone, setEveryone] = useState(savedJobs.length === 0);
  const [selected, setSelected] = useState(savedJobs);
  const [saved, setSaved] = useState(false);

  const marked = priority !== "none";
  const audience = marked && !everyone ? selected : [];
  const dirty = priority !== savedPriority || !sameJobs(audience, savedJobs);
  const missingJobs = marked && !everyone && selected.length === 0;
  const choices = jobChoices(savedJobs, jobs);

  return (
    <section className={CARD}>
      <h2 className="font-medium">{t("Priority")}</h2>
      <form
        className="space-y-3"
        onSubmit={async (e) => {
          e.preventDefault();
          setSaved(await act(() => classroom.setPriority(classId, priority, audience)));
        }}
      >
        <select
          aria-label={t("Priority")}
          className={`${FIELD} max-w-full`}
          disabled={busy}
          value={priority}
          onChange={(e) => setPriority(e.target.value as Priority)}
        >
          {PRIORITIES.map((value) => (
            <option key={value} value={value}>
              {t(value === "none" ? "None" : PRIORITY_LABELS[value])}
            </option>
          ))}
        </select>
        {marked && (
          <fieldset disabled={busy} className="space-y-2 text-sm">
            <legend className="mb-2 font-medium">{t("Who is it for?")}</legend>
            <label className="flex items-center gap-2">
              <input
                type="radio"
                name={audienceName}
                checked={everyone}
                onChange={() => setEveryone(true)}
              />
              {t("All students")}
            </label>
            <label className="flex items-center gap-2">
              <input
                type="radio"
                name={audienceName}
                checked={!everyone}
                onChange={() => setEveryone(false)}
              />
              {t("Students with these jobs")}
            </label>
            {!everyone && (
              <div className="space-y-2 pl-6">
                {choices.map((job) => (
                  <label key={job} className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={selected.includes(job)}
                      onChange={(e) =>
                        setSelected((all) =>
                          e.target.checked ? [...all, job] : all.filter((item) => item !== job),
                        )
                      }
                    />
                    <span className="min-w-0 break-words">{job}</span>
                  </label>
                ))}
                {choices.length === 0 && (
                  <p className={MUTED}>
                    {t("No account has a job yet. Add jobs in user management first.")}
                  </p>
                )}
              </div>
            )}
          </fieldset>
        )}
        {priority === "required" && (
          <p className={MUTED}>{t("Saving adds these students to the class.")}</p>
        )}
        <div className="flex items-center gap-3">
          <Button type="submit" size="sm" loading={busy} disabled={!dirty || missingJobs}>
            {t("Save")}
          </Button>
          <span role="status" className={MUTED}>
            {saved && !dirty ? t("Saved") : ""}
          </span>
        </div>
      </form>
    </section>
  );
}
