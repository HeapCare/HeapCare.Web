import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PatientChartNavigation } from "./PatientChartNavigation";

describe("PatientChartNavigation", () => {
  it("always shows the current consultation and only permissioned history sections", () => {
    render(
      <PatientChartNavigation
        activeSection="consultation"
        onChange={vi.fn()}
        canViewVisits={false}
        canViewPrescriptions={false}
      />
    );

    expect(screen.getByRole("navigation", { name: "Patient Chart sections" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Current consultation" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByRole("button", { name: "Visit history" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Prescriptions" })).not.toBeInTheDocument();
  });

  it("switches between the history sections exposed to the current membership", () => {
    const onChange = vi.fn();
    render(
      <PatientChartNavigation
        activeSection="visits"
        onChange={onChange}
        canViewVisits
        canViewPrescriptions
      />
    );

    expect(screen.getByRole("button", { name: "Visit history" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "Prescriptions" }));
    expect(onChange).toHaveBeenCalledWith("prescriptions");
    fireEvent.click(screen.getByRole("button", { name: "Current consultation" }));
    expect(onChange).toHaveBeenCalledWith("consultation");
  });

  it("exposes a permissioned prescription section without exposing visit history", () => {
    render(
      <PatientChartNavigation
        activeSection="prescriptions"
        onChange={vi.fn()}
        canViewVisits={false}
        canViewPrescriptions
      />
    );

    expect(screen.getByRole("button", { name: "Prescriptions" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByRole("button", { name: "Visit history" })).not.toBeInTheDocument();
  });
});
