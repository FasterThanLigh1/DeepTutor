"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { SettingsPageHeader, inputClass } from "@/components/settings/shared";
import {
  fetchSupportContact,
  saveSupportContact,
  type SupportContact,
} from "@/features/easy-mode/api";
import Button from "@/shared/ui/Button";

type Status = "loading" | "load-failed" | "idle" | "saving" | "saved" | "save-failed";

const MAX_CHARS = 200;
const ADDRESS_MAX_CHARS = 500;
const SINGLE_LINE_FIELDS = [
  { name: "name", label: "Name", type: "text" },
  { name: "role", label: "Role", type: "text" },
  { name: "department", label: "Department", type: "text" },
  { name: "phone", label: "Phone number", type: "tel" },
  { name: "email", label: "Email address", type: "email" },
] as const;

/** Administrators choose who people reach from the Help page. */
export default function HelpContactSettingsSection() {
  const { t } = useTranslation();
  const [contact, setContact] = useState<SupportContact | null>(null);
  const [status, setStatus] = useState<Status>("loading");

  useEffect(() => {
    fetchSupportContact().then(
      (saved) => {
        setContact(saved);
        setStatus("idle");
      },
      () => setStatus("load-failed"),
    );
  }, []);

  const change = (field: keyof SupportContact, value: string) => {
    setContact((current) => current && { ...current, [field]: value });
    setStatus("idle");
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!contact) return;
    setStatus("saving");
    try {
      setContact(await saveSupportContact(contact));
      setStatus("saved");
    } catch {
      setStatus("save-failed");
    }
  };

  return (
    <div>
      <SettingsPageHeader
        title={t("Help contact")}
        description={t("Everyone sees this person on the Help page.")}
      />
      {status === "loading" ? <p>{t("Loading...")}</p> : null}
      {status === "load-failed" ? (
        <p role="alert">{t("The contact details could not be loaded.")}</p>
      ) : null}
      {contact ? (
        <form onSubmit={(event) => void save(event)} className="grid max-w-xl gap-4">
          {SINGLE_LINE_FIELDS.map(({ name, label, type }) => (
            <label key={name} className="grid gap-1.5 text-[14px] font-medium">
              {t(label)}
              <input
                name={name}
                type={type}
                maxLength={MAX_CHARS}
                value={contact[name]}
                onChange={(event) => change(name, event.target.value)}
                className={`${inputClass} font-normal`}
              />
            </label>
          ))}
          <label className="grid gap-1.5 text-[14px] font-medium">
            {t("Office address")}
            <textarea
              name="address"
              rows={3}
              maxLength={ADDRESS_MAX_CHARS}
              value={contact.address}
              onChange={(event) => change("address", event.target.value)}
              className={`${inputClass} font-normal`}
            />
          </label>
          <div className="flex items-center gap-3">
            <Button type="submit" disabled={status === "saving"}>
              {t("Save")}
            </Button>
            <p role="status">{status === "saved" ? t("Saved") : ""}</p>
          </div>
          {status === "save-failed" ? (
            <p role="alert" className="text-[var(--destructive)]">
              {t("Your change was not saved. Check your internet connection and try again.")}
            </p>
          ) : null}
        </form>
      ) : null}
    </div>
  );
}
