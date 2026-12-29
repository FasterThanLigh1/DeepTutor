"use client";

import { useState } from "react";
import { useTranslation } from "react-i18next";
import Button from "@/shared/ui/Button";
import { Dialog } from "@/shared/ui/Dialog";
import { Field } from "@/shared/ui/Field";
import { saveUserInfo, type UserInfoFields } from "@/lib/profile-api";

const INPUTS = [
  { key: "full_name", label: "Full name", autoComplete: "name" },
  { key: "company", label: "Company", autoComplete: "organization" },
  { key: "department", label: "Department", autoComplete: "off" },
  { key: "job", label: "Job", autoComplete: "organization-title" },
] as const;
const MAX_CHARS = 100;

function pickFields(source: Partial<UserInfoFields>): UserInfoFields {
  const { full_name = "", company = "", department = "", job = "" } = source;
  return { full_name, company, department, job };
}

export function UserInfoForm({
  initial,
  onSave,
  onSaved,
  onDirtyChange,
  ownDetails = true,
}: {
  initial: Partial<UserInfoFields>;
  onSave: (info: UserInfoFields) => Promise<UserInfoFields>;
  onSaved: (info: UserInfoFields) => void;
  onDirtyChange?: (dirty: boolean) => void;
  /** False when editing someone else, so the browser does not offer your own details. */
  ownDetails?: boolean;
}) {
  const { t } = useTranslation();
  const [saved, setSaved] = useState(() => pickFields(initial));
  const [fields, setFields] = useState(saved);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const isDirty = (next: UserInfoFields, base: UserInfoFields) =>
    INPUTS.some(({ key }) => next[key] !== base[key]);

  function change(next: UserInfoFields) {
    setFields(next);
    setDone(false);
    onDirtyChange?.(isDirty(next, saved));
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const stored = await onSave(fields);
      setSaved(stored);
      setFields(stored);
      setDone(true);
      onDirtyChange?.(false);
      onSaved(stored);
    } catch (failure) {
      const reason = failure instanceof Error ? failure.message : String(failure);
      setError(`${t("Failed to save user information")}: ${reason}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-3 sm:max-w-md">
      {INPUTS.map(({ key, label, autoComplete }, index) => (
        <Field key={key} label={t(label)}>
          <input
            value={fields[key]}
            // The dialog focuses this on open; on a page it does nothing.
            data-autofocus={index === 0 || undefined}
            maxLength={MAX_CHARS}
            disabled={busy}
            autoComplete={ownDetails ? autoComplete : "off"}
            onChange={(event) => change({ ...fields, [key]: event.target.value })}
            className="w-full rounded-lg border border-[var(--border)] bg-transparent px-3 py-2 text-sm text-[var(--foreground)] outline-none focus:border-[var(--ring)] focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
          />
        </Field>
      ))}
      {error && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
      <div className="flex items-center gap-3">
        <Button type="submit" size="sm" loading={busy} disabled={!isDirty(fields, saved)}>
          {t("Save")}
        </Button>
        <span role="status" className="text-sm text-[var(--muted-foreground)]">
          {done ? t("Saved") : ""}
        </span>
      </div>
    </form>
  );
}

/** The same form for an admin editing another account. */
export function UserInfoDialog({
  user,
  onSaved,
  onClose,
}: {
  user: { username: string } & Partial<UserInfoFields>;
  onSaved: (info: UserInfoFields) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [dirty, setDirty] = useState(false);
  const [askDiscard, setAskDiscard] = useState(false);

  return (
    <Dialog
      open
      size="sm"
      title={t("User information of {{username}}", { username: user.username })}
      closeLabel={t("Close")}
      onClose={() => (dirty ? setAskDiscard(true) : onClose())}
    >
      <UserInfoForm
        initial={user}
        ownDetails={false}
        onSave={(info) => saveUserInfo(user.username, info)}
        onSaved={onSaved}
        onDirtyChange={(next) => {
          setDirty(next);
          if (!next) setAskDiscard(false);
        }}
      />
      {askDiscard && (
        <div role="alert" className="mt-4 flex flex-wrap items-center gap-2 text-sm">
          <span className="mr-auto">{t("Discard your changes?")}</span>
          <Button variant="ghost" size="sm" onClick={() => setAskDiscard(false)}>
            {t("Keep editing")}
          </Button>
          <Button variant="danger" size="sm" onClick={onClose}>
            {t("Discard")}
          </Button>
        </div>
      )}
    </Dialog>
  );
}
