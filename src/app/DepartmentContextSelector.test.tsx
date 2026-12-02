import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DepartmentContextSelector } from "./DepartmentContextSelector";

const departments = [
  { id: "department-medicine", hospitalId: "hospital-1", name: "Medicine", code: "MED" },
  { id: "department-cardiology", hospitalId: "hospital-1", name: "Cardiology", code: "CARD" }
];

describe("DepartmentContextSelector", () => {
  it("shows the shared department context and reports a changed selection", () => {
    const onChange = vi.fn();
    render(
      <DepartmentContextSelector
        departments={departments}
        selectedDepartmentId="department-medicine"
        loading={false}
        disabled={false}
        onChange={onChange}
      />
    );

    const select = screen.getByRole("combobox", { name: "Working department" });
    expect(select).toHaveValue("department-medicine");
    expect(screen.getByText(/Shared context for appointments, queue, clinical work and billing/)).toBeInTheDocument();

    fireEvent.change(select, { target: { value: "department-cardiology" } });
    expect(onChange).toHaveBeenCalledWith("department-cardiology");
  });

  it("keeps the selector disabled while departments are loading", () => {
    render(
      <DepartmentContextSelector
        departments={[]}
        selectedDepartmentId=""
        loading={true}
        disabled={false}
        onChange={vi.fn()}
      />
    );

    expect(screen.getByRole("combobox", { name: "Working department" })).toBeDisabled();
    expect(screen.getByRole("option", { name: "Loading departments…" })).toBeInTheDocument();
  });

  it("does not offer an empty enabled selector when no departments are available", () => {
    render(
      <DepartmentContextSelector
        departments={[]}
        selectedDepartmentId=""
        loading={false}
        disabled={false}
        onChange={vi.fn()}
      />
    );

    expect(screen.getByRole("combobox", { name: "Working department" })).toBeDisabled();
    expect(screen.getByRole("option", { name: "No departments available" })).toBeInTheDocument();
  });

  it("distinguishes a department load failure from an empty department list", () => {
    render(
      <DepartmentContextSelector
        departments={[]}
        selectedDepartmentId=""
        loading={false}
        error="The department list could not be loaded."
        disabled={false}
        onChange={vi.fn()}
      />
    );

    expect(screen.getByRole("combobox", { name: "Working department" })).toBeDisabled();
    expect(screen.getByRole("option", { name: "Departments could not be loaded" })).toBeInTheDocument();
  });

  it("respects a disabled workflow context", () => {
    render(
      <DepartmentContextSelector
        departments={departments}
        selectedDepartmentId="department-medicine"
        loading={false}
        disabled={true}
        onChange={vi.fn()}
      />
    );

    expect(screen.getByRole("combobox", { name: "Working department" })).toBeDisabled();
  });
});
