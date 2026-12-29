"use client";

import { useState } from "react";
import { useTranslation } from "react-i18next";
import Button from "@/shared/ui/Button";
import { classroom, type CertificateFields } from "../api";
import { FIELD } from "./shared";

const INPUTS = [
  { key: "full_name", label: "Full name", maxLength: 100, required: true },
  { key: "program", label: "Program name", maxLength: 120, required: true },
  { key: "level", label: "Level (optional)", maxLength: 60, required: false },
] as const;

export default function CertificateForm({
  classId,
  studentId,
  username,
  fullName,
  className,
  onIssued,
}: {
  classId: string;
  studentId: string;
  username: string;
  fullName?: string;
  className: string;
  onIssued: () => Promise<unknown>;
}) {
  const { t } = useTranslation();
  const [fields, setFields] = useState<CertificateFields | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (!fields) {
    return (
      <Button
        variant="secondary"
        size="sm"
        onClick={() => setFields({ full_name: fullName || username, program: className, level: "" })}
      >
        {t("Give certificate")}
      </Button>
    );
  }
  return (
    <form
      className="space-y-2 py-2"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError("");
        try {
          await classroom.issueCertificate(classId, studentId, fields);
          await onIssued();
        } catch (failure) {
          setError(failure instanceof Error ? failure.message : String(failure));
        } finally {
          setBusy(false);
        }
      }}
    >
      {INPUTS.map(({ key, label, maxLength, required }) => (
        <label key={key} className="block">
          {t(label)}
          <input
            className={`${FIELD} mt-1 block w-full`}
            maxLength={maxLength}
            required={required}
            value={fields[key]}
            onChange={(e) => setFields({ ...fields, [key]: e.target.value })}
          />
        </label>
      ))}
      {error && (
        <p role="alert" className="text-red-600">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" size="sm" loading={busy}>
          {t("Give certificate")}
        </Button>
        <Button variant="ghost" size="sm" disabled={busy} onClick={() => setFields(null)}>
          {t("Cancel")}
        </Button>
      </div>
    </form>
  );
}
