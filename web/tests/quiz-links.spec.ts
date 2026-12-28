import { expect, it } from "vitest";
import { normalizeMarkdownForDisplay } from "@/lib/markdown-display";

const PATH = "/classes/quizzes/4ce14b8b637f4467afd513c587a072d4";
const LINK = `[Open quiz](${PATH})`;

it.each([
  [`Access it here: [${PATH}]`, `Access it here: ${LINK}`],
  [`[${PATH}](${PATH})`, LINK],
  [`Quiz 1 (${PATH})`, `Quiz 1 ${LINK}`],
  [`Go to \`${PATH}\`.`, `Go to ${LINK}.`],
  [`Go to ${PATH}.`, `Go to ${LINK}.`],
])("turns the bare quiz path in %j into a link", (input, expected) => {
  expect(normalizeMarkdownForDisplay(input)).toBe(expected);
  expect(normalizeMarkdownForDisplay(expected)).toBe(expected);
});

it.each([
  `[Quiz 1](${PATH})`,
  `https://example.com${PATH}`,
  `\`GET ${PATH}\``,
  `\`\`\`\n${PATH}\n\`\`\``,
  "/classes/quizzes/unknown",
])("leaves %j alone", (input) => {
  expect(normalizeMarkdownForDisplay(input)).toBe(input);
});
