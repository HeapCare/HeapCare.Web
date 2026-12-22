import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { GovernanceAndFacilityOpsWorkspace } from "./GovernanceAndFacilityOpsWorkspace";

describe("GovernanceAndFacilityOpsWorkspace", () => {
  it("loads entitlements, break-glass, DSRs, and utility inspections for authorized permissions", async () => {
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/entitlements")) {
        return new Response(JSON.stringify([{ id: "e1", tenantId: "t1", moduleCode: "M22", isEnabled: false, activationGateStatus: "Gated", gateNotes: "Pending", updatedAtUtc: "2026-12-22T00:00:00Z" }]), { status: 200 });
      }
      return new Response(JSON.stringify([]), { status: 200 });
    }));

    render(
      <GovernanceAndFacilityOpsWorkspace
        baseUrl="https://api.example.test"
        accessToken="tok"
        tenantId="t1"
        hospitalId="h1"
        permissions={["platform.entitlement.read", "security.breakglass.manage", "privacy.dsr.manage", "facility.inspection.manage"]}
      />
    );

    await waitFor(() => expect(screen.getByText(/Module entitlements/i)).toBeInTheDocument());
    expect(screen.getByText("M22")).toBeInTheDocument();
  });
});
