"use client";

import Link from "next/link";
import {
  ALargeSmall,
  ChevronDown,
  ChevronRight,
  ListOrdered,
  MessageCircle,
  School,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { useAuthStatus } from "@/hooks/useAuthStatus";
import { useCanAsk } from "../destinations";
import { useEasyMode } from "../EasyModeContext";
import { easyColumn, easyPage, easyRow, easyRows, easyTitle } from "../styles";
import { SupportContactCard } from "./SupportContactCard";

function HelpTopic({
  icon: Icon,
  title,
  paragraphs,
}: {
  icon: LucideIcon;
  title: string;
  paragraphs: string[];
}) {
  return (
    <details className="group">
      <summary className={`${easyRow} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}>
        <Icon aria-hidden />
        <span className="flex-1">{title}</span>
        <ChevronDown aria-hidden className="transition-transform group-open:rotate-180" />
      </summary>
      <div className="space-y-3 border-b border-[var(--border)] py-4 pl-[3.1rem] pr-2 leading-relaxed">
        {paragraphs.map((paragraph) => (
          <p key={paragraph}>{paragraph}</p>
        ))}
      </div>
    </details>
  );
}

export function HelpPage() {
  const { t } = useTranslation();
  const { canUseClasses } = useAuthStatus();
  const canAsk = useCanAsk();
  const { update } = useEasyMode();
  return (
    <div className={easyPage}>
      <div className={easyColumn}>
        <h1 className={easyTitle}>{t("How can we help?")}</h1>
        <div className={easyRows}>
          {canAsk ? (
            <HelpTopic
              icon={MessageCircle}
              title={t("How to ask a good question")}
              paragraphs={[
                t("Write the way you would talk to a teacher. Short and simple is fine."),
                t("Say what you already know, and what you find hard."),
                t("If the answer is not clear, say so. You can ask as many times as you like."),
              ]}
            />
          ) : null}
          <HelpTopic
            icon={ShieldCheck}
            title={t("When to double-check an answer")}
            paragraphs={[
              t("AI can sound sure and still be wrong."),
              t(
                "For health, money, legal matters or exams, check with a teacher, a book or an expert.",
              ),
              t("Never share passwords or ID numbers."),
            ]}
          />
          {canUseClasses ? (
            <HelpTopic
              icon={School}
              title={t("How to join a class")}
              paragraphs={[
                t("Open Classes in the menu and choose a class to see what is inside."),
                t("If you cannot find your class, ask your teacher or an administrator to add you."),
              ]}
            />
          ) : null}
          <Link href="/preferences" className={easyRow}>
            <ALargeSmall aria-hidden />
            <span className="flex-1">{t("Make the text bigger")}</span>
            <ChevronRight aria-hidden />
          </Link>
          <button type="button" onClick={() => void update({ intro: "welcome" })} className={easyRow}>
            <ListOrdered aria-hidden />
            <span className="flex-1">{t("See the welcome steps again")}</span>
            <ChevronRight aria-hidden />
          </button>
        </div>
        <SupportContactCard />
      </div>
    </div>
  );
}
