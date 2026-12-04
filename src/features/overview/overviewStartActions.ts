export interface OverviewWorkspaceCapabilities {
  canReadPatients: boolean;
  canRegisterPatients: boolean;
  canReadAppointments: boolean;
  canManageAppointments: boolean;
  canReadQueue: boolean;
  canReadClinical: boolean;
  canOpenAdmissions: boolean;
  canReadBilling: boolean;
  canReadFacilities: boolean;
  canReadStaff: boolean;
  canManageMemberships: boolean;
}

export interface OverviewStartAction {
  id: string;
  title: string;
  description: string;
  href: string;
}

const ACTIONS: Record<string, OverviewStartAction> = {
  patientSearch: {
    id: "patient-search",
    title: "Find a patient",
    description: "Search the hospital patient register and continue an authorized visit workflow.",
    href: "#reception"
  },
  patientRegistration: {
    id: "patient-registration",
    title: "Register a new patient",
    description: "Complete the duplicate review and create a hospital patient registration.",
    href: "#patient-registration"
  },
  appointments: {
    id: "appointments",
    title: "Appointments",
    description: "Review scheduled visits and use the appointment workflow available to your role.",
    href: "#appointment-management"
  },
  queue: {
    id: "queue",
    title: "Department queue",
    description: "Review arrivals and follow the authorized department queue workflow.",
    href: "#queue"
  },
  clinical: {
    id: "clinical",
    title: "Clinical workspace",
    description: "Open your clinical work area and continue an authorized patient encounter.",
    href: "#clinical"
  },
  admissions: {
    id: "ipd-admissions",
    title: "IPD admission requests",
    description: "Open admission requests in your assigned hospital scope. Approval and bed placement remain separate authorized steps.",
    href: "#admissions"
  },
  billing: {
    id: "billing",
    title: "Billing",
    description: "Open the billing workspace for the services and financial operations assigned to you.",
    href: "#billing"
  },
  facilities: {
    id: "facilities",
    title: "Hospital structure",
    description: "Review departments and facility configuration available in your hospital scope.",
    href: "#facilities"
  },
  staff: {
    id: "staff",
    title: "Staff and providers",
    description: "Review staff profiles and hospital assignments available to your membership.",
    href: "#staff-management"
  },
  memberships: {
    id: "memberships",
    title: "Team access",
    description: "Review tenant memberships, roles and organization scopes you are authorized to manage.",
    href: "#memberships"
  },
  setup: {
    id: "setup",
    title: "Hospital setup checklist",
    description: "Continue reviewing the configuration checks shown for this hospital.",
    href: "#overview-setup-title"
  }
};

const ROLE_PRIORITY: Record<string, readonly string[]> = {
  // Platform operators use the separately verified platform control plane;
  // never suggest tenant-scoped hospital workspaces from this helper.
  PlatformOperator: [],
  HospitalAdmin: ["setup", "facilities", "staff", "memberships", "patientSearch", "patientRegistration", "appointments", "queue", "admissions", "billing"],
  PatientRegistrar: ["patientSearch", "patientRegistration", "appointments", "queue", "setup"],
  ClinicalUser: ["clinical", "admissions", "queue", "patientSearch", "appointments"],
  FacilityManager: ["facilities", "staff", "setup", "appointments", "queue", "billing"],
  FacilityViewer: ["facilities", "setup", "appointments", "queue"]
};

// Built-in role order is a preference, not a filter. Capabilities added through
// other active assignments remain discoverable after the primary job's tasks.
const DEFAULT_ACTION_ORDER = [
  "clinical", "admissions", "patientSearch", "patientRegistration",
  "appointments", "queue", "billing", "facilities", "staff", "memberships", "setup"
] as const;

export function getOverviewStartActions(
  primaryRole: string,
  capabilities: OverviewWorkspaceCapabilities,
  maximum = 4
): OverviewStartAction[] {
  const allowed: Record<string, boolean> = {
    patientSearch: capabilities.canReadPatients,
    patientRegistration: capabilities.canRegisterPatients,
    appointments: capabilities.canReadAppointments || capabilities.canManageAppointments,
    queue: capabilities.canReadQueue,
    clinical: capabilities.canReadClinical,
    admissions: capabilities.canOpenAdmissions,
    billing: capabilities.canReadBilling,
    facilities: capabilities.canReadFacilities,
    staff: capabilities.canReadStaff,
    memberships: capabilities.canManageMemberships,
    setup: capabilities.canReadFacilities || capabilities.canReadStaff || capabilities.canManageMemberships
  };
  // Platform operations are a separate control plane, never a hospital shortcut list.
  if (primaryRole === "PlatformOperator") return [];

  const priority = ROLE_PRIORITY[primaryRole] ?? DEFAULT_ACTION_ORDER;
  const orderedKeys = [
    ...priority,
    ...DEFAULT_ACTION_ORDER.filter(key => !priority.includes(key))
  ];
  return orderedKeys
    .filter(key => allowed[key])
    .slice(0, Math.max(0, maximum))
    .map(key => ACTIONS[key]);
}
