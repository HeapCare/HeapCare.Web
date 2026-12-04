import { fireEvent, render,screen } from "@testing-library/react";
import type { ComponentProps } from "react";
import { describe,expect,it,vi } from "vitest";
import type { Department } from "../../api/heapcare";
import { ClinicalWorkspace } from "./ClinicalWorkspace";

const departments: Department[] = [
  { id: "department-a", hospitalId: "hospital-a", name: "Medicine", code: "MED" },
  { id: "department-b", hospitalId: "hospital-a", name: "Cardiology", code: "CARD" }
];

function renderWorkspace(values: Partial<ComponentProps<typeof ClinicalWorkspace>> = {}) {
  const onDepartmentChange = vi.fn();
  const onBusinessDateChange = vi.fn();
  const onBusyChange = vi.fn();
  const props: ComponentProps<typeof ClinicalWorkspace> = {
    baseUrl: "https://api.example.test",
    accessToken: "synthetic-test-token",
    tenantId: "tenant-a",
    hospitalId: "hospital-a",
    departments: [],
    departmentsLoading: false,
    isActive: false,
    permissions: ["encounter.read"],
    preferredDepartmentId: "",
    preferredBusinessDate: "2026-12-04",
    timeZoneId: "Asia/Kolkata",
    onDepartmentChange,
    onBusinessDateChange,
    onBusyChange,
    ...values
  };
  return { ...render(<ClinicalWorkspace {...props} />), props, onDepartmentChange, onBusinessDateChange, onBusyChange };
}

describe("ClinicalWorkspace", () => {
  it("explains why the clinical queue is unavailable when no departments exist", () => {
    renderWorkspace();

    expect(screen.getByRole("heading", { name: "Outpatient consultations" })).toBeInTheDocument();
    expect(screen.getByText(/No departments are available in this hospital context/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Refresh clinical queue" })).toBeDisabled();
    expect(screen.getByText(/The queue view contains operational tokens only/)).toBeInTheDocument();
  });

  it("does not choose an arbitrary department when multiple departments are available", () => {
    renderWorkspace({ departments });

    expect(screen.getByLabelText("Department")).toHaveValue("");
    expect(screen.getByRole("button", { name: "Refresh clinical queue" })).toBeDisabled();
    expect(screen.getByRole("option", { name: /Medicine/ })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: /Cardiology/ })).toBeInTheDocument();
  });

  it("explains that signing and amendments require a verified clinician privilege", () => {
    renderWorkspace({ permissions: ["encounter.read", "encounter.manage", "encounter.sign", "encounter.amend"] });

    expect(screen.getByText(/Signing and amendments additionally require a verified clinician identity, current professional credential and active hospital\/department clinical privilege/)).toBeInTheDocument();
  });

  it("keeps the clinical worklist date synchronized with shared workspace context", () => {
    const { props, rerender } = renderWorkspace({ preferredBusinessDate: "2026-12-04" });
    expect(screen.getByLabelText("Queue date")).toHaveValue("2026-12-04");

    rerender(<ClinicalWorkspace {...props} preferredBusinessDate="2026-12-05" />);
    expect(screen.getByLabelText("Queue date")).toHaveValue("2026-12-05");
  });

  it("publishes a clinical date selection to the shared workspace context", () => {
    const { onBusinessDateChange } = renderWorkspace();
    fireEvent.change(screen.getByLabelText("Queue date"), { target: { value: "2026-12-06" } });
    expect(onBusinessDateChange).toHaveBeenCalledWith("2026-12-06");
  });

  it("uses the only available department as the initial selection", () => {
    renderWorkspace({ departments: [departments[0]] });

    expect(screen.getByLabelText("Department")).toHaveValue("department-a");
    expect(screen.getByRole("button", { name: "Refresh clinical queue" })).toBeEnabled();
  });
});
