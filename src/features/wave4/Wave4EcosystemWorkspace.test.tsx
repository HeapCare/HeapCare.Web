import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Wave4EcosystemWorkspace } from "./Wave4EcosystemWorkspace";

describe("Wave4EcosystemWorkspace", () => {
  it("renders gated notice, waitlist, and interoperability queue controls", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify([]), { status: 200 })));

    render(
      <Wave4EcosystemWorkspace
        baseUrl="https://api.example.test"
        accessToken="tok"
        tenantId="t1"
        hospitalId="h1"
        permissions={["appointment.waitlist.manage", "interop.exchange.manage"]}
      />
    );

    await waitFor(() => expect(screen.getByText(/Appointment waitlist/i)).toBeInTheDocument());
    expect(screen.getByText(/server-gated until explicit activation approval/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Queue FHIR message/i })).toBeDisabled();
  });
});
