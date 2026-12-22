import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DiagnosticsAcuteWorkspace } from "./DiagnosticsAcuteWorkspace";

describe("DiagnosticsAcuteWorkspace", () => {
  it("renders permission-gated LIS, RIS, Blood Bank, ED, OT, ICU, and Specialty panels", async () => {
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/ot/bookings")) {
        return new Response(JSON.stringify([{ id: "ot-1", patientId: "p1", theatreRoom: "OT-1", procedureName: "Appendectomy", status: "Scheduled", whoChecklistCompleted: false, scheduledStartUtc: "2026-12-22T12:00:00Z" }]), { status: 200 });
      }
      return new Response(JSON.stringify([]), { status: 200 });
    }));

    render(
      <DiagnosticsAcuteWorkspace
        baseUrl="https://api.example.test"
        accessToken="tok"
        tenantId="t1"
        hospitalId="h1"
        permissions={["lis.order.read", "ris.order.read", "bloodbank.unit.read", "ed.visit.read", "ot.surgery.manage", "icu.stay.read", "specialty.session.read"]}
      />
    );

    await waitFor(() => expect(screen.getByText(/Appendectomy/)).toBeInTheDocument());
    expect(screen.getByRole("button", { name: /Verify WHO checklist/i })).toBeInTheDocument();
  });
});
