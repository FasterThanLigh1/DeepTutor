import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { classroom, type Certificate } from "@/features/classroom/api";
import CertificateForm from "@/features/classroom/components/CertificateForm";
import CertificatesPage from "@/features/classroom/components/CertificatesPage";

vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

const certificate: Certificate = {
  id: "x1",
  code: "NHG-2026-000001",
  class_id: "c1",
  class_name: "IPMS",
  student: "sam",
  full_name: "Sam Tran",
  program: "IPMS basics",
  level: "",
  issued_on: "2026-12-29",
  issued_by: "tina",
  can_delete: false,
};

beforeEach(() => {
  vi.restoreAllMocks();
});

it("prefills the form and keeps what was typed when giving fails", async () => {
  const issue = vi
    .spyOn(classroom, "issueCertificate")
    .mockRejectedValue(new Error("Already has one"));
  const user = userEvent.setup();
  render(
    <CertificateForm
      classId="c1"
      studentId="s1"
      username="sam"
      className="IPMS"
      onIssued={async () => {}}
    />,
  );
  await user.click(screen.getByRole("button", { name: "Give certificate" }));
  const name = screen.getByRole("textbox", { name: "Full name" });
  expect(name).toHaveValue("sam");
  expect(screen.getByRole("textbox", { name: "Program name" })).toHaveValue("IPMS");

  await user.clear(name);
  await user.type(name, "Sam Tran");
  await user.click(screen.getByRole("button", { name: "Give certificate" }));
  expect(issue).toHaveBeenCalledWith("c1", "s1", {
    full_name: "Sam Tran",
    program: "IPMS",
    level: "",
  });
  expect(await screen.findByRole("alert")).toHaveTextContent("Already has one");
  expect(name).toHaveValue("Sam Tran");
});

it("lists certificates by class and lets a student only download", async () => {
  vi.spyOn(classroom, "certificates").mockResolvedValue({ certificates: [certificate] });
  const download = vi.spyOn(classroom, "downloadCertificate").mockResolvedValue();
  const user = userEvent.setup();
  render(<CertificatesPage />);
  expect(await screen.findByRole("heading", { name: "IPMS" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Delete" })).toBeNull();
  await user.click(screen.getByRole("button", { name: "Download PDF" }));
  expect(download).toHaveBeenCalledWith("x1", "NHG-2026-000001");
});

it("deletes only after confirming", async () => {
  vi.spyOn(classroom, "certificates").mockResolvedValue({
    certificates: [{ ...certificate, can_delete: true }],
  });
  const remove = vi.spyOn(classroom, "deleteCertificate").mockResolvedValue({});
  const user = userEvent.setup();
  render(<CertificatesPage />);
  await user.click(await screen.findByRole("button", { name: "Delete" }));
  expect(remove).not.toHaveBeenCalled();
  const buttons = screen.getAllByRole("button", { name: "Delete" });
  await user.click(buttons[buttons.length - 1]);
  expect(remove).toHaveBeenCalledWith("x1");
});
