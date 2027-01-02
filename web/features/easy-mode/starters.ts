import { BookOpen, CalendarDays, ListOrdered, PenLine, type LucideIcon } from "lucide-react";

export interface EasyStarter {
  icon: LucideIcon;
  /** i18n key */
  label: string;
  /** i18n key. Complete on its own: the tutor asks for whatever is missing. */
  prompt: string;
}

export const EASY_STARTERS: readonly EasyStarter[] = [
  {
    icon: BookOpen,
    label: "Explain something in everyday words",
    prompt: "Explain something to me in everyday words. First, ask me what I want to understand.",
  },
  {
    icon: PenLine,
    label: "Give me practice questions, easy to hard",
    prompt:
      "Give me practice questions that go from easy to hard. First, ask me what I want to practice.",
  },
  {
    icon: ListOrdered,
    label: "Help me with a problem, one step at a time",
    prompt: "Help me with a problem, one step at a time. First, ask me what the problem is.",
  },
  {
    icon: CalendarDays,
    label: "Make me a study plan",
    prompt: "Make me a study plan. First, ask me what I want to learn and how much time I have.",
  },
];
