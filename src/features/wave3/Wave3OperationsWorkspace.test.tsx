import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Wave3OperationsWorkspace } from "./Wave3OperationsWorkspace";

describe("Wave3OperationsWorkspace", () => {
  it("loads KPIs, claims, journals, quality indicators, safety events, and templates", async () => {
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/analytics/kpis")) {
        return new Response(JSON.stringify({ registeredPatients: 12, activeAdmissions: 3, openLabOrders: 4, pendingInsuranceClaims: 2, openSafetyEvents: 1 }), { status: 200 });
      }
      return new Response(JSON.stringify([]), { status: 200 });
    }));

    render(
      <Wave3OperationsWorkspace
        baseUrl="https://api.example.test"
        accessToken="tok"
        tenantId="t1"
        hospitalId="h1"
        permissions={["analytics.kpi.read", "insurance.claim.manage", "accounting.ledger.manage", "quality.nabh.manage", "safety.incident.manage", "document.template.manage"]}
      />
    );

    await waitFor(() => expect(screen.getByText(/Hospital KPI summary/i)).toBeInTheDocument());
    expect(screen.getByText(/Patients: 12/)).toBeInTheDocument();
  });
});
