export const WORKSPACE_MODULE_SECTIONS = [
  "clinical",
  "admissions",
  "nursing",
  "diagnostics-acute",
  "reception",
  "patient-registration",
  "overview",
  "appointment-management",
  "staff-management",
  "queue",
  "billing",
  "facilities",
  "vendors",
  "requisitions",
  "pharmacy",
  "enterprise-ops",
  "ecosystem-interop",
  "mrn-policy",
  "memberships",
  "roles",
  "audit",
  "governance",
  "platform-tenants"
] as const;

export type WorkspaceModuleSection = typeof WORKSPACE_MODULE_SECTIONS[number];

export type WorkspaceNavigationGroup =
  | "my-work"
  | "patient-journey"
  | "clinical-care"
  | "hospital-operations"
  | "administration"
  | "platform";

const WORKSPACE_NAVIGATION_GROUP_SECTIONS: Record<WorkspaceNavigationGroup, readonly string[]> = {
  "my-work": ["overview"],
  "patient-journey": ["reception", "patient-registration", "appointment-management", "queue"],
  "clinical-care": ["clinical", "admissions", "nursing", "diagnostics-acute"],
  "hospital-operations": ["billing", "facilities", "vendors", "requisitions", "pharmacy", "enterprise-ops", "ecosystem-interop"],
  administration: ["staff-management", "mrn-policy", "memberships", "roles", "audit", "governance"],
  platform: ["platform-tenants"]
};

/** Opens the task group containing the active route; disclosure of other groups is native and user-controlled. */
export function isWorkspaceNavigationGroupActive(
  group: WorkspaceNavigationGroup,
  activeSection: string
): boolean {
  return WORKSPACE_NAVIGATION_GROUP_SECTIONS[group].includes(activeSection);
}

export function getWorkspaceNavigationGroupForSection(
  activeSection: string
): WorkspaceNavigationGroup | null {
  return (Object.keys(WORKSPACE_NAVIGATION_GROUP_SECTIONS) as WorkspaceNavigationGroup[])
    .find(group => WORKSPACE_NAVIGATION_GROUP_SECTIONS[group].includes(activeSection)) ?? null;
}

const WORKSPACE_SECTION_TITLES: Record<string, string> = {
  overview: "My work",
  reception: "Patient desk",
  "staff-management": "Staff and providers",
  "appointment-management": "Appointments",
  appointments: "Appointment booking",
  queue: "Arrival queue",
  billing: "Billing and payments",
  facilities: "Facility and beds",
  vendors: "Procurement vendors",
  requisitions: "Requisition drafts",
  pharmacy: "Pharmacy operations",
  "enterprise-ops": "Finance, quality & analytics",
  "ecosystem-interop": "Ecosystem & interoperability",
  "mrn-policy": "Patient identifiers",
  memberships: "Team access",
  roles: "Roles and permissions",
  audit: "Audit and compliance",
  governance: "Governance and privacy",
  "platform-tenants": "Tenant lifecycle",
  "patient-registration": "Register a patient",
  admissions: "Admission decisions",
  nursing: "Nursing and MAR",
  "diagnostics-acute": "Diagnostics & acute care",
  clinical: "Clinical worklist"
};

/**
 * Names the page currently selected in the shell. Capabilities determine which
 * routes may be shown, but must not override the title of the active route.
 */
export function getActiveWorkspaceTitle(
  activeSection: string,
  canReadPatients: boolean,
  isAuthenticated: boolean
): string {
  if (WORKSPACE_SECTION_TITLES[activeSection]) return WORKSPACE_SECTION_TITLES[activeSection];
  if (activeSection === "reception" || canReadPatients || !isAuthenticated) return "Reception workspace";
  return "Hospital workspace";
}

export function isWorkspaceModuleSection(value: string): value is WorkspaceModuleSection {
  return (WORKSPACE_MODULE_SECTIONS as readonly string[]).includes(value);
}

export function getRequestedWorkspaceSection(pathname: string, hash: string): string {
  const fragment = hash.startsWith("#") ? hash.slice(1) : hash;
  if (isWorkspaceModuleSection(fragment)) return fragment;
  return pathname === "/" ? "" : pathname.replace(/^\/+|\/+$/g, "");
}

export function getCanonicalWorkspaceLocation(
  section: string,
  hash: string,
  legacyHashSection: boolean
): string {
  const fragment = legacyHashSection
    ? (section ? `#${section}` : "")
    : hash || (section ? `#${section}` : "");
  return section ? `/${section}${fragment}` : `/${fragment}`;
}

export function isWorkspaceSectionActive(activeSection: string, section: WorkspaceModuleSection): boolean {
  return activeSection === section;
}

export function resolveAuthorizedWorkspaceSection(
  requestedSection: string,
  allowedSections: readonly string[],
  defaultSection: string
): string {
  return allowedSections.includes(requestedSection) ? requestedSection : defaultSection;
}
