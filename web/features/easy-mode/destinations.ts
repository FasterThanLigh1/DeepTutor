"use client";

import { CircleHelp, LibraryBig, MessageCircle, School, type LucideIcon } from "lucide-react";
import { usePathname } from "next/navigation";
import { navVisibleUnderPolicy } from "@/components/sidebar/nav-entries";
import { useAuthStatus } from "@/hooks/useAuthStatus";

export interface EasyDestination {
  href: string;
  /** i18n key */
  label: string;
  icon: LucideIcon;
  active: boolean;
}

const ASK = { href: "/chat", label: "Ask", icon: MessageCircle };
const CLASSES = { href: "/classes", label: "Classes", icon: School };
const LIBRARY = { href: "/library", label: "Library", icon: LibraryBig };
const HELP = { href: "/help", label: "Help", icon: CircleHelp };

export function isUnderPath(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Whether this account may ask questions in the chat. */
export function useCanAsk(): boolean {
  const { learningPolicy } = useAuthStatus();
  return navVisibleUnderPolicy(ASK.href, learningPolicy?.allowedSurfaces ?? null);
}

/** The short menu: the same four places on a computer and on a phone. */
export function useEasyDestinations(): EasyDestination[] {
  const pathname = usePathname() ?? "";
  const { canUseClasses } = useAuthStatus();
  const canAsk = useCanAsk();
  return [...(canAsk ? [ASK] : []), ...(canUseClasses ? [CLASSES] : []), LIBRARY, HELP].map(
    (destination) => ({ ...destination, active: isUnderPath(pathname, destination.href) }),
  );
}
