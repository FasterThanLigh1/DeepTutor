import i18n from "i18next";
import { mapMarkdownProse } from "./markdown-fences";

const QUIZ_PATH = String.raw`\/classes\/quizzes\/[0-9a-f]{32}(?![\w/-])`;

/** Links and code are matched first so that they are skipped, unless they hold only a quiz path. */
const QUIZ_REFERENCE = new RegExp(
  [
    String.raw`\[${QUIZ_PATH}\](?:\(${QUIZ_PATH}\))?`,
    String.raw`(?<!\])\(${QUIZ_PATH}\)`,
    "`" + QUIZ_PATH + "`",
    String.raw`(?<skip>\[[^\]\n]*\]\([^)\n]*\)|` + "`[^`\\n]*`)",
    String.raw`(?<![\w/.:"'=(\[-])${QUIZ_PATH}`,
  ].join("|"),
  "g",
);

/** Smaller models print a quiz's path as plain text; make it a link students can open. */
export function linkifyQuizPaths(content: string): string {
  if (!content.includes("/classes/quizzes/")) return content;
  return mapMarkdownProse(content, (prose) =>
    prose.replace(QUIZ_REFERENCE, (match, ...rest) => {
      const { skip } = rest.at(-1) as { skip?: string };
      if (skip) return match;
      const path = new RegExp(QUIZ_PATH).exec(match)?.[0];
      return `[${i18n.t("Open quiz") || "Open quiz"}](${path})`;
    }),
  );
}
