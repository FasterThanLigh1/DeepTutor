"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslation } from "react-i18next";
import { useEasyDestinations } from "../destinations";

interface EasyNavLinksProps {
  className: string;
  activeClassName: string;
}

export function EasyNavLinks({ className, activeClassName }: EasyNavLinksProps) {
  const { t } = useTranslation();
  const pathname = usePathname();
  const destinations = useEasyDestinations();
  return destinations.map(({ href, label, icon: Icon, active }) => (
    <Link
      key={href}
      // The place you are in keeps its page, so an open conversation is not lost.
      href={active ? pathname : href}
      prefetch={false}
      aria-current={active ? "page" : undefined}
      className={`${className} ${active ? activeClassName : ""}`}
    >
      <Icon aria-hidden className="size-[1.3rem] shrink-0" />
      {t(label)}
    </Link>
  ));
}
