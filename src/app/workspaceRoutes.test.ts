import { describe, expect, it } from "vitest";
import {
  getActiveWorkspaceTitle,
  getCanonicalWorkspaceLocation,
  getRequestedWorkspaceSection,
  getWorkspaceNavigationGroupForSection,
  isWorkspaceNavigationGroupActive,
  isWorkspaceSectionActive,
  resolveAuthorizedWorkspaceSection
} from "./workspaceRoutes";

describe("route-level workspace navigation", () => {
  it("labels the patient desk from the active route even when clinical permission is also present", () => {
    expect(getActiveWorkspaceTitle("reception", true, true)).toBe("Patient desk");
  });

  it("labels the clinical worklist only when the Clinical route is active", () => {
    expect(getActiveWorkspaceTitle("clinical", true, true)).toBe("Clinical worklist");
  });

  it("resolves the tenant audit workspace under Administration", () => {
    expect(getRequestedWorkspaceSection("/audit", "#audit")).toBe("audit");
    expect(getActiveWorkspaceTitle("audit", false, true)).toBe("Audit and compliance");
    expect(getWorkspaceNavigationGroupForSection("audit")).toBe("administration");
    expect(isWorkspaceNavigationGroupActive("administration", "audit")).toBe(true);
  });

  it("labels the overview route as My work", () => {
    expect(getActiveWorkspaceTitle("overview", false, true)).toBe("My work");
  });

  it("keeps sign-in and unknown-route fallbacks understandable", () => {
    expect(getActiveWorkspaceTitle("", false, false)).toBe("Reception workspace");
    expect(getActiveWorkspaceTitle("unknown", false, true)).toBe("Hospital workspace");
  });

  it("resolves stable module paths and legacy hash links", () => {
    expect(getRequestedWorkspaceSection("/billing", "#billing")).toBe("billing");
    expect(getRequestedWorkspaceSection("/", "#clinical")).toBe("clinical");
    expect(getRequestedWorkspaceSection("/appointment-management", "")).toBe("appointment-management");
    expect(getRequestedWorkspaceSection("/roles", "#roles")).toBe("roles");
    expect(getRequestedWorkspaceSection("/admissions", "#admissions")).toBe("admissions");
  });

  it("preserves non-module anchors while canonicalizing legacy module hashes", () => {
    expect(getCanonicalWorkspaceLocation("billing", "#billing", true)).toBe("/billing#billing");
    expect(getCanonicalWorkspaceLocation("billing", "#workspace-main", false)).toBe("/billing#workspace-main");
    expect(getCanonicalWorkspaceLocation("", "#workspace-main", false)).toBe("/#workspace-main");
    expect(getCanonicalWorkspaceLocation("", "#reception", true)).toBe("/");
  });

  it("redirects a FacilityViewer away from direct Reception links while preserving Facilities access", () => {
    const allowedSections = ["overview", "facilities"];
    const requestedSection = getRequestedWorkspaceSection("/reception", "#reception");

    expect(requestedSection).toBe("reception");
    expect(resolveAuthorizedWorkspaceSection(requestedSection, allowedSections, "overview")).toBe("overview");
    expect(resolveAuthorizedWorkspaceSection("facilities", allowedSections, "overview")).toBe("facilities");
  });

  it("resolves the active workspace to one navigation disclosure group", () => {
    expect(getWorkspaceNavigationGroupForSection("overview")).toBe("my-work");
    expect(getWorkspaceNavigationGroupForSection("reception")).toBe("patient-journey");
    expect(getWorkspaceNavigationGroupForSection("clinical")).toBe("clinical-care");
    expect(getWorkspaceNavigationGroupForSection("billing")).toBe("hospital-operations");
    expect(getRequestedWorkspaceSection("/vendors", "#vendors")).toBe("vendors");
    expect(getActiveWorkspaceTitle("vendors", false, true)).toBe("Procurement vendors");
    expect(getWorkspaceNavigationGroupForSection("vendors")).toBe("hospital-operations");
    expect(getRequestedWorkspaceSection("/pharmacy", "#pharmacy")).toBe("pharmacy");
    expect(getActiveWorkspaceTitle("pharmacy", false, true)).toBe("Pharmacy operations");
    expect(getWorkspaceNavigationGroupForSection("pharmacy")).toBe("hospital-operations");
    expect(getWorkspaceNavigationGroupForSection("roles")).toBe("administration");
    expect(getWorkspaceNavigationGroupForSection("platform-tenants")).toBe("platform");
    expect(getWorkspaceNavigationGroupForSection("")).toBeNull();
    expect(getWorkspaceNavigationGroupForSection("unknown")).toBeNull();
  });

  it("opens only the navigation group containing the active workspace by default", () => {
    expect(isWorkspaceNavigationGroupActive("my-work", "overview")).toBe(true);
    expect(isWorkspaceNavigationGroupActive("hospital-operations", "overview")).toBe(false);
    expect(isWorkspaceNavigationGroupActive("patient-journey", "reception")).toBe(true);
    expect(isWorkspaceNavigationGroupActive("patient-journey", "appointment-management")).toBe(true);
    expect(isWorkspaceNavigationGroupActive("clinical-care", "admissions")).toBe(true);
    expect(isWorkspaceNavigationGroupActive("hospital-operations", "billing")).toBe(true);
    expect(isWorkspaceNavigationGroupActive("hospital-operations", "vendors")).toBe(true);
    expect(isWorkspaceNavigationGroupActive("administration", "memberships")).toBe(true);
    expect(isWorkspaceNavigationGroupActive("platform", "platform-tenants")).toBe(true);

    expect(isWorkspaceNavigationGroupActive("clinical-care", "reception")).toBe(false);
    expect(isWorkspaceNavigationGroupActive("hospital-operations", "clinical")).toBe(false);
    expect(isWorkspaceNavigationGroupActive("administration", "billing")).toBe(false);
    expect(isWorkspaceNavigationGroupActive("patient-journey", "")).toBe(false);
  });

  it("keeps route visibility tied to the active authorized workspace", () => {
    expect(isWorkspaceSectionActive("clinical", "clinical")).toBe(true);
    expect(isWorkspaceSectionActive("clinical", "billing")).toBe(false);
  });
});
