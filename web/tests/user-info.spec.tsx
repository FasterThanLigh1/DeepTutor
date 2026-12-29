import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import CertificateForm from "@/features/classroom/components/CertificateForm";
import { UserInfoDialog, UserInfoForm } from "@/features/multi-user/components/UserInfoForm";
import * as api from "@/lib/api";

vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const EMPTY = { full_name: "", company: "", department: "", job: "" };
/** The dialog moves focus on its first frame; typing before that would be interrupted. */
const dialogReady = () =>
  waitFor(() => expect(screen.getByRole("textbox", { name: "Full name" })).toHaveFocus());

beforeEach(() => {
  vi.restoreAllMocks();
});

it("saves the information and shows what the server stored", async () => {
  const onSave = vi.fn(async () => ({ ...EMPTY, full_name: "Sam Tran" }));
  const onSaved = vi.fn();
  const user = userEvent.setup();
  render(<UserInfoForm initial={{ company: "NHG" }} onSave={onSave} onSaved={onSaved} />);
  expect(screen.getByRole("textbox", { name: "Company" })).toHaveValue("NHG");
  expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();

  await user.clear(screen.getByRole("textbox", { name: "Company" }));
  await user.type(screen.getByRole("textbox", { name: "Full name" }), " Sam Tran ");
  await user.click(screen.getByRole("button", { name: "Save" }));

  expect(onSave).toHaveBeenCalledWith({ ...EMPTY, full_name: " Sam Tran " });
  expect(await screen.findByText("Saved")).toBeInTheDocument();
  expect(screen.getByRole("textbox", { name: "Full name" })).toHaveValue("Sam Tran");
  expect(onSaved).toHaveBeenCalledWith({ ...EMPTY, full_name: "Sam Tran" });
});

it("lets an admin save another account, keeping the input when it fails", async () => {
  const fetch = vi
    .spyOn(api, "apiFetch")
    .mockResolvedValueOnce(json({ detail: "User not found" }, 404))
    .mockResolvedValueOnce(json({ ...EMPTY, job: "Dev" }));
  const onSaved = vi.fn();
  const user = userEvent.setup();
  render(<UserInfoDialog user={{ username: "sam lee" }} onSaved={onSaved} onClose={vi.fn()} />);

  await dialogReady();
  const job = screen.getByRole("textbox", { name: "Job" });
  await user.type(job, "Dev");
  await user.click(screen.getByRole("button", { name: "Save" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("User not found");
  expect(job).toHaveValue("Dev");

  await user.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(onSaved).toHaveBeenCalledWith({ ...EMPTY, job: "Dev" }));
  expect(fetch.mock.calls[1][0]).toContain("/api/auth/users/sam%20lee/info");
});

it("asks before discarding unsaved changes", async () => {
  const onClose = vi.fn();
  const user = userEvent.setup();
  render(<UserInfoDialog user={{ username: "sam" }} onSaved={vi.fn()} onClose={onClose} />);
  await dialogReady();
  await user.type(screen.getByRole("textbox", { name: "Job" }), "Dev");
  await user.keyboard("{Escape}");
  expect(onClose).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "Discard" }));
  expect(onClose).toHaveBeenCalled();
});

it.each([
  ["Sam Tran", "Sam Tran"],
  ["", "sam"],
])("prefills the certificate name from full name %j", async (fullName, expected) => {
  const user = userEvent.setup();
  render(
    <CertificateForm
      classId="c1"
      studentId="s1"
      username="sam"
      fullName={fullName}
      className="IPMS"
      onIssued={async () => {}}
    />,
  );
  await user.click(screen.getByRole("button", { name: "Give certificate" }));
  expect(screen.getByRole("textbox", { name: "Full name" })).toHaveValue(expected);
});
