"use client";

import { useState } from "react";
import { useTranslation } from "react-i18next";
import Button from "@/shared/ui/Button";
import { FIELD } from "./shared";

export default function CreateClassForm({
  busy,
  onCreate,
}: {
  busy: boolean;
  onCreate: (name: string) => Promise<boolean>;
}) {
  const { t } = useTranslation();
  const [name, setName] = useState("");
  return (
    <form
      className="flex gap-2"
      onSubmit={async (event) => {
        event.preventDefault();
        if (await onCreate(name)) setName("");
      }}
    >
      <input
        required
        aria-label={t("Class name")}
        placeholder={t("Class name")}
        className={`${FIELD} min-w-0 flex-1`}
        value={name}
        onChange={(event) => setName(event.target.value)}
      />
      <Button type="submit" size="sm" loading={busy}>
        {t("Create class")}
      </Button>
    </form>
  );
}
