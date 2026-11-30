import { fireEvent,render,screen,waitFor } from "@testing-library/react";
import type { User } from "oidc-client-ts";
import { beforeEach,describe,expect,it,vi } from "vitest";
import {
  activatePlatformTenant,
  bootstrapPlatformOperator,
  createDepartment,
  createHospital,
  createPlatformTenant,
  provisionInitialTenantAdministrator
} from "../../api/heapcare";
import { PlatformOnboarding } from "./PlatformOnboarding";

vi.mock("../../api/heapcare", async importOriginal => {
  const actual = await importOriginal<typeof import("../../api/heapcare")>();
  return {
    ...actual,
    activatePlatformTenant: vi.fn(),
    bootstrapPlatformOperator: vi.fn(),
    createDepartment: vi.fn(),
    createHospital: vi.fn(),
    createPlatformTenant: vi.fn(),
    provisionInitialTenantAdministrator: vi.fn()
  };
});

const user = {
  access_token: "synthetic-access-token",
  profile: {
    iss: "https://identity.example.test",
    sub: "synthetic-platform-operator"
  }
} as unknown as User;

function renderOnboarding() {
  const onComplete = vi.fn().mockResolvedValue(undefined);
  return { ...render(<PlatformOnboarding user={user} onComplete={onComplete} />), onComplete };
}

describe("PlatformOnboarding", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("VITE_OIDC_AUTHORITY", "https://identity.example.test");
    vi.mocked(bootstrapPlatformOperator).mockResolvedValue({ status: "Provisioned" });
    vi.mocked(createPlatformTenant).mockResolvedValue({
      id: "tenant-1",
      name: "Example Hospital Group",
      slug: "example-hospital-group",
      status: "Provisioning",
      createdAtUtc: "2026-11-30T00:00:00Z",
      updatedAtUtc: "2026-11-30T00:00:00Z"
    });
    vi.mocked(provisionInitialTenantAdministrator).mockResolvedValue(undefined);
    vi.mocked(activatePlatformTenant).mockResolvedValue({
      id: "tenant-1",
      name: "Example Hospital Group",
      slug: "example-hospital-group",
      status: "Active",
      createdAtUtc: "2026-11-30T00:00:00Z",
      updatedAtUtc: "2026-11-30T00:00:00Z"
    });
    vi.mocked(createHospital).mockResolvedValue({
      id: "hospital-1",
      tenantId: "tenant-1",
      name: "Example Hospital",
      code: "EX"
    });
    vi.mocked(createDepartment).mockResolvedValue({
      id: "department-1",
      hospitalId: "hospital-1",
      name: "General Medicine",
      code: "GEN"
    });
  });

  it("keeps tenant provisioning unavailable until the one-time local bootstrap completes", async () => {
    renderOnboarding();

    expect(screen.getByRole("button", { name: "Bootstrap platform operator" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Create tenant" })).toBeDisabled();

    fireEvent.change(screen.getByLabelText("One-time local bootstrap secret"), {
      target: { value: "synthetic-local-secret" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Bootstrap platform operator" }));

    await waitFor(() => expect(bootstrapPlatformOperator).toHaveBeenCalledTimes(1));
    expect(bootstrapPlatformOperator).toHaveBeenCalledWith(
      expect.any(String),
      "synthetic-access-token",
      "synthetic-local-secret"
    );
    expect(screen.getByText(/Platform operator provisioned for the signed-in identity/)).toBeInTheDocument();
    expect(screen.getByLabelText("One-time local bootstrap secret")).toBeDisabled();
  });

  it("provisions the initial tenant administrator before creating the hospital hierarchy", async () => {
    const { onComplete } = renderOnboarding();

    fireEvent.change(screen.getByLabelText("One-time local bootstrap secret"), {
      target: { value: "synthetic-local-secret" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Bootstrap platform operator" }));
    await waitFor(() => expect(screen.getByText(/Platform operator provisioned/)).toBeInTheDocument());

    fireEvent.change(screen.getByLabelText("Tenant / hospital group name"), {
      target: { value: "Example Hospital Group" }
    });
    fireEvent.change(screen.getByLabelText("Unique tenant slug"), {
      target: { value: "example-hospital-group" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Create tenant" }));
    await waitFor(() => expect(screen.getByText(/Tenant created in Provisioning state/)).toBeInTheDocument());

    fireEvent.click(screen.getByRole("button", {
      name: "Provision initial administrator and activate tenant"
    }));
    await waitFor(() => expect(activatePlatformTenant).toHaveBeenCalledTimes(1));
    expect(provisionInitialTenantAdministrator).toHaveBeenCalledWith(
      expect.any(String),
      "synthetic-access-token",
      "tenant-1",
      "https://identity.example.test",
      "synthetic-platform-operator"
    );

    fireEvent.change(screen.getByLabelText("Hospital name"), {
      target: { value: "Example Hospital" }
    });
    fireEvent.change(screen.getByLabelText("Hospital code (optional)"), {
      target: { value: "EX" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Create hospital and department" }));

    await waitFor(() => expect(screen.getByText(/Setup complete/)).toBeInTheDocument());
    expect(createHospital).toHaveBeenCalledTimes(1);
    expect(createDepartment).toHaveBeenCalledTimes(1);
    expect(onComplete).toHaveBeenCalledTimes(1);
  });
});
