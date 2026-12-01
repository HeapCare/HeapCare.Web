import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  listClinicalPrivileges,
  listClinicianIdentityLinks,
  listProfessionalCredentialEvidence,
  listTenantMemberships,
  requestClinicianIdentityLink,
  reviewProfessionalCredentialEvidence
} from "../../api/heapcare";
import { ClinicianGovernancePanel } from "./ClinicianGovernancePanel";

vi.mock("../../api/heapcare", () => ({
  ApiError: class ApiError extends Error { constructor(readonly status: number) { super("API error"); } },
  listClinicalPrivileges: vi.fn(),
  listClinicianIdentityLinks: vi.fn(),
  listProfessionalCredentialEvidence: vi.fn(),
  listTenantMemberships: vi.fn(),
  requestClinicianIdentityLink: vi.fn(),
  reviewProfessionalCredentialEvidence: vi.fn(),
  registerProfessionalCredentialEvidence: vi.fn(),
  reviewClinicianIdentityLink: vi.fn(),
  revokeProfessionalCredentialEvidence: vi.fn(),
  requestClinicalPrivilege: vi.fn(),
  reviewClinicalPrivilege: vi.fn()
}));

const listLinks = vi.mocked(listClinicianIdentityLinks);
const listCredentials = vi.mocked(listProfessionalCredentialEvidence);
const listPrivileges = vi.mocked(listClinicalPrivileges);
const listAccounts = vi.mocked(listTenantMemberships);
const requestLink = vi.mocked(requestClinicianIdentityLink);
const reviewCredential = vi.mocked(reviewProfessionalCredentialEvidence);

const staff = {
  id: "staff-1",
  staffCode: "DOC-01",
  givenName: "Asha",
  middleName: null,
  familyName: "Patil",
  providerDesignation: "Consultant",
  isActive: true,
  createdAtUtc: "",
  updatedAtUtc: "",
  assignments: [{
    id: "assignment-1",
    hospitalId: "hospital-1",
    departmentId: "department-1",
    effectiveFrom: "2026-01-01",
    effectiveTo: null,
    isActive: true
  }]
};

const departments = [{ id: "department-1", hospitalId: "hospital-1", name: "Medicine", code: "MED" }];
const props = {
  baseUrl: "https://api.example.test",
  accessToken: "token",
  tenantId: "tenant-1",
  hospitalId: "hospital-1",
  staff,
  departments,
  permissions: ["staff.read", "staff.manage"],
  canReadAccounts: false,
  onBusyChange: vi.fn()
};

const emptyPage = { items: [], page: 1, pageSize: 50, totalCount: 0, totalPages: 0 };

describe("clinician governance panel", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    listLinks.mockResolvedValue([]);
    listCredentials.mockResolvedValue([]);
    listPrivileges.mockResolvedValue([]);
    listAccounts.mockResolvedValue(emptyPage);
    requestLink.mockResolvedValue({
      id: "link-1", staffProfileId: staff.id, userIdentityId: "identity-1",
      status: "Pending", requestedAtUtc: "2026-12-01T10:00:00Z", approvedAtUtc: null, reasonCode: "onboarding"
    });
    reviewCredential.mockResolvedValue({
      id: "evidence-1", staffProfileId: staff.id, evidenceType: "Professional registration",
      issuingAuthority: "State Medical Council", status: "Verified", validFrom: "2026-01-01",
      validUntil: "2027-12-31", verifiedAtUtc: "2026-12-01T10:00:00Z", reviewReasonCode: "evidence_checked"
    });
  });

  it("links a staff profile to a selected active tenant account using its opaque identity key", async () => {
    const account = {
      id: "membership-1",
      issuer: "https://login.example.test",
      subject: "doctor-subject-123",
      role: "ClinicalUser",
      isActive: true,
      createdAtUtc: "",
      updatedAtUtc: "",
      scopes: [],
      userIdentityId: "identity-1"
    };
    listAccounts.mockResolvedValue({ items: [account], page: 1, pageSize: 50, totalCount: 1, totalPages: 1 });
    render(<ClinicianGovernancePanel
      {...props}
      canReadAccounts
      permissions={[
        "staff.read", "staff.manage", "membership.manage",
        "clinician.identity.read", "clinician.identity.link.request"
      ]}
    />);

    const accountPicker = await screen.findByLabelText("Existing active tenant account *");
    await waitFor(() => expect(accountPicker).toHaveValue("identity-1"));
    expect(screen.getByRole("option", { name: "doctor-subject-123 · ClinicalUser" })).toHaveValue("identity-1");

    fireEvent.change(screen.getByLabelText("Link request reason *"), { target: { value: "verified_onboarding" } });
    fireEvent.click(screen.getByRole("button", { name: "Request identity link" }));

    await waitFor(() => expect(requestLink).toHaveBeenCalledWith(
      props.baseUrl,
      props.accessToken,
      props.tenantId,
      staff.id,
      { userIdentityId: "identity-1", reasonCode: "verified_onboarding" }
    ));
    expect(await screen.findByText("Identity link request submitted for independent review.")).toBeInTheDocument();
  });

  it("requires a decision reason before an independent reviewer verifies credential evidence", async () => {
    listCredentials.mockResolvedValue([{
      id: "evidence-1", staffProfileId: staff.id, evidenceType: "Professional registration",
      issuingAuthority: "State Medical Council", status: "Pending", validFrom: "2026-01-01",
      validUntil: "2027-12-31", verifiedAtUtc: null, reviewReasonCode: null
    }]);
    render(<ClinicianGovernancePanel
      {...props}
      permissions={["staff.read", "staff.manage", "clinician.credential.read", "clinician.credential.manage"]}
    />);

    const reason = await screen.findByLabelText("Independent decision reason code");
    fireEvent.change(reason, { target: { value: "evidence_checked" } });
    fireEvent.click(screen.getByRole("button", { name: "Verify evidence" }));

    await waitFor(() => expect(reviewCredential).toHaveBeenCalledWith(
      props.baseUrl, props.accessToken, props.tenantId, staff.id, "evidence-1", true, "evidence_checked"
    ));
  });

  it("keeps privilege activation disabled when the active identity-link prerequisite is missing", async () => {
    listCredentials.mockResolvedValue([{
      id: "evidence-1", staffProfileId: staff.id, evidenceType: "Professional registration",
      issuingAuthority: "State Medical Council", status: "Verified", validFrom: "2026-01-01",
      validUntil: "2027-12-31", verifiedAtUtc: "2026-11-01T10:00:00Z", reviewReasonCode: "verified"
    }]);
    listPrivileges.mockResolvedValue([{
      id: "privilege-1", staffProfileId: staff.id, hospitalId: "hospital-1",
      departmentId: "department-1", capabilityCode: "opd.encounter.sign", status: "Pending",
      effectiveFrom: "2026-12-01", effectiveUntil: null, revokedAtUtc: null, reasonCode: "requested"
    }]);
    render(<ClinicianGovernancePanel
      {...props}
      permissions={[
        "staff.read", "staff.manage",
        "clinician.identity.read",
        "clinician.credential.read",
        "clinician.privilege.read", "clinician.privilege.manage"
      ]}
    />);

    const decisionReason = await screen.findByLabelText("Independent decision reason code");
    fireEvent.change(decisionReason, { target: { value: "precondition_check" } });
    const activate = await screen.findByRole("button", { name: "Activate privilege" });
    expect(activate).toBeDisabled();
    expect(screen.getByText(/Activation blocked until this staff profile has a current assignment/)).toBeInTheDocument();
  });

  it("does not expose governance mutations when staff.manage is absent", async () => {
    listCredentials.mockResolvedValue([]);
    render(<ClinicianGovernancePanel
      {...props}
      permissions={["staff.read", "clinician.credential.read", "clinician.credential.manage"]}
    />);
    expect(await screen.findByText("No credential evidence has been recorded.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Register evidence" })).not.toBeInTheDocument();
  });
});
