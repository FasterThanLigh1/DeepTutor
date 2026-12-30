import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import { initI18n } from "@/i18n/init";
import { ReaderPageField, pageFromInput } from "@/components/reading/ReaderPageField";

initI18n("en");

it("keeps a typed page inside the document", () => {
  expect(pageFromInput("12", 153)).toBe(12);
  expect(pageFromInput("999", 153)).toBe(153);
  expect(pageFromInput("0", 153)).toBe(1);
  expect(pageFromInput("abc", 153)).toBeNull();
  expect(pageFromInput("", 153)).toBeNull();
});

it("shows the page and total, and goes to a typed page on Enter", () => {
  const onGoTo = vi.fn();
  const { rerender } = render(<ReaderPageField page={1} total={153} onGoTo={onGoTo} />);
  const field = screen.getByRole("textbox", { name: "Go to page" });
  expect(field).toHaveValue("1");
  expect(screen.getByText("/ 153")).toBeInTheDocument();

  fireEvent.change(field, { target: { value: "40" } });
  fireEvent.keyDown(field, { key: "Enter" });
  expect(onGoTo).toHaveBeenCalledExactlyOnceWith(40);

  rerender(<ReaderPageField page={40} total={153} onGoTo={onGoTo} />);
  expect(field).toHaveValue("40");
  fireEvent.change(field, { target: { value: "7" } });
  fireEvent.keyDown(field, { key: "Escape" });
  expect(field).toHaveValue("40");
  expect(onGoTo).toHaveBeenCalledTimes(1);
});
