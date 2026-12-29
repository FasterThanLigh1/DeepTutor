"use client";

import Link from "next/link";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import Button from "@/shared/ui/Button";
import { classroom, type Certificate } from "../api";
import { CARD, MUTED, Page, useLoad } from "./shared";

const load = async () => (await classroom.certificates()).certificates;

function groupByClass(certificates: Certificate[]) {
  const groups = new Map<string, Certificate[]>();
  for (const certificate of certificates) {
    const group = groups.get(certificate.class_id) ?? [];
    groups.set(certificate.class_id, [...group, certificate]);
  }
  return [...groups];
}

export default function CertificatesPage() {
  const { t } = useTranslation();
  const { data, error, busy, act } = useLoad(load);
  const [doomed, setDoomed] = useState<Certificate | null>(null);

  return (
    <Page error={error}>
      <Link href="/classes" className={MUTED}>
        ← {t("Classes")}
      </Link>
      <h1 className="text-xl font-semibold">{t("Certificates")}</h1>
      {!data && !error && <p className={MUTED}>{t("Loading...")}</p>}
      {data?.length === 0 && (
        <p className={MUTED}>
          {t(
            "No certificates yet. A class teacher or admin gives one after every quiz of the class is submitted and graded.",
          )}
        </p>
      )}
      {groupByClass(data ?? []).map(([classId, certificates]) => (
        <section key={classId} className={CARD}>
          <h2 className="font-medium">{certificates[0].class_name}</h2>
          <ul className="divide-y divide-[var(--border)] text-sm">
            {certificates.map((certificate) => (
              <li key={certificate.id} id={certificate.id} className="py-2">
                <CertificateRow
                  certificate={certificate}
                  busy={busy}
                  onDownload={() =>
                    act(() => classroom.downloadCertificate(certificate.id, certificate.code))
                  }
                  onDelete={() => setDoomed(certificate)}
                />
              </li>
            ))}
          </ul>
        </section>
      ))}
      <ConfirmDialog
        open={doomed !== null}
        tone="danger"
        title={t("Delete certificate")}
        confirmLabel={t("Delete")}
        busy={busy}
        onConfirm={async () => {
          if (!doomed) return;
          await act(() => classroom.deleteCertificate(doomed.id));
          setDoomed(null);
        }}
        onCancel={() => setDoomed(null)}
      >
        {t("The certificate of “{{name}}” will be deleted. It cannot be undone.", {
          name: doomed?.full_name,
        })}
      </ConfirmDialog>
    </Page>
  );
}

function CertificateRow({
  certificate,
  busy,
  onDownload,
  onDelete,
}: {
  certificate: Certificate;
  busy: boolean;
  onDownload: () => void;
  onDelete: () => void;
}) {
  const { t } = useTranslation();
  // The class page links to one certificate by its id.
  const [open] = useState(() => window.location.hash === `#${certificate.id}`);
  const details = [
    [t("Student"), certificate.student],
    [t("Program"), certificate.program],
    [t("Level"), certificate.level],
    [t("Issued on"), new Date(`${certificate.issued_on}T00:00`).toLocaleDateString("en-GB")],
    [t("Issued by"), certificate.issued_by],
    [t("Certificate code"), certificate.code],
  ].filter(([, value]) => value);
  return (
    <div className="flex flex-wrap items-start gap-2">
      <details open={open} className="min-w-48 flex-1">
        <summary className="cursor-pointer py-1 font-medium">{certificate.full_name}</summary>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 py-2">
          {details.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className={MUTED}>{label}</dt>
              <dd className="break-words">{value}</dd>
            </div>
          ))}
        </dl>
      </details>
      <Button variant="secondary" size="sm" disabled={busy} onClick={onDownload}>
        {t("Download PDF")}
      </Button>
      {certificate.can_delete && (
        <Button variant="ghost" size="sm" disabled={busy} onClick={onDelete}>
          {t("Delete")}
        </Button>
      )}
    </div>
  );
}
