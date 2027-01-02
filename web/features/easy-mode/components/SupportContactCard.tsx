"use client";

import Link from "next/link";
import { Mail, MapPin, Phone } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAuthStatus } from "@/hooks/useAuthStatus";
import { fetchSupportContact, type SupportContact } from "../api";
import { easyOutlineButton, easyPrimaryButton } from "../styles";

type ContactState = { status: "loading" } | { status: "failed" } | { status: "ready"; contact: SupportContact };

/** Keeps the digits a phone can dial: "(028) 1234 5678" becomes "02812345678". */
function dialable(phone: string): string {
  return phone.replace(/[^\d+]/g, "");
}

function ContactDetails({ contact }: { contact: SupportContact }) {
  const { t } = useTranslation();
  const position = [contact.role, contact.department].filter(Boolean).join(", ");
  return (
    <>
      <div className="select-text">
        {contact.name ? <p className="font-semibold">{contact.name}</p> : null}
        {position ? <p>{position}</p> : null}
        {contact.address ? (
          <p className="mt-2 flex gap-2">
            <MapPin aria-hidden className="mt-0.5 size-[1.3rem] shrink-0 text-[var(--primary)]" />
            <span className="whitespace-pre-line">{contact.address}</span>
          </p>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-2.5">
        {contact.phone ? (
          <a href={`tel:${dialable(contact.phone)}`} className={easyPrimaryButton}>
            <Phone aria-hidden className="size-[1.3rem] shrink-0" />
            {t("Call {{phone}}", { phone: contact.phone })}
          </a>
        ) : null}
        {contact.email ? (
          <a
            href={`mailto:${contact.email}`}
            className={`${contact.phone ? easyOutlineButton : easyPrimaryButton} [overflow-wrap:anywhere]`}
          >
            <Mail aria-hidden className="size-[1.3rem] shrink-0" />
            {t("Email {{email}}", { email: contact.email })}
          </a>
        ) : null}
      </div>
    </>
  );
}

/** The person to reach when the app cannot help. */
export function SupportContactCard() {
  const { t } = useTranslation();
  const { enabled, isAdmin } = useAuthStatus();
  const [state, setState] = useState<ContactState>({ status: "loading" });

  const load = useCallback(async () => {
    try {
      setState({ status: "ready", contact: await fetchSupportContact() });
    } catch {
      setState({ status: "failed" });
    }
  }, []);
  useEffect(() => {
    // The first load starts from the "loading" state set above.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const retry = () => {
    setState({ status: "loading" });
    void load();
  };

  const hasContact = state.status === "ready" && Object.values(state.contact).some(Boolean);
  return (
    <section className="flex flex-col gap-3" aria-busy={state.status === "loading"}>
      <h2 className="text-[1.1rem] font-semibold">{t("Still stuck?")}</h2>
      {state.status === "loading" ? <p>{t("Loading...")}</p> : null}
      {state.status === "failed" ? (
        <div role="alert" className="flex flex-wrap items-center gap-3">
          <p>{t("The contact details could not be loaded.")}</p>
          <button type="button" onClick={retry} className={easyOutlineButton}>
            {t("Try again")}
          </button>
        </div>
      ) : null}
      {state.status === "ready" && hasContact ? <ContactDetails contact={state.contact} /> : null}
      {state.status === "ready" && !hasContact ? (
        <>
          <p>
            {t(
              "The contact details of a person who can help will appear here. Until then, ask your teacher or the person who gave you this account.",
            )}
          </p>
          {isAdmin || !enabled ? (
            <div>
              <Link href="/settings/help-contact" className={easyOutlineButton}>
                {t("Add contact details")}
              </Link>
            </div>
          ) : null}
        </>
      ) : null}
    </section>
  );
}
