export interface OverviewRoleGuidanceCapabilities {
  canReadPatients?: boolean;
  canRegisterPatients?: boolean;
  canReadAppointments?: boolean;
  canPublishAvailability?: boolean;
  canReadQueue?: boolean;
  canReadClinical?: boolean;
  canOpenAdmissions?: boolean;
  canReadBilling?: boolean;
  canReadFacilities?: boolean;
  canReadStaff?: boolean;
  canManageMemberships?: boolean;
}

const ROLE_GUIDANCE: Record<string, string> = {
  PatientRegistrar:
    "Use the Patient journey shortcuts to find or register patients, arrange visits and follow the department queue. Only actions allowed by your selected hospital and department are shown.",
  ClinicalUser:
    "Use Clinical care to review permitted encounters and continue consultation work. Patient identity, signing and prescribing remain subject to server-side access and clinical-privilege checks.",
  HospitalAdmin:
    "Start by reviewing hospital readiness, then use the administration and operations areas needed for daily coordination. Each link remains limited to your assigned scope.",
  FacilityManager:
    "Start with the facility structure and operational setup for your assigned hospital. Staff and other controls appear only when your membership allows them.",
  FacilityViewer:
    "Use this workspace to review facility structure and available operational summaries. Your current access is read-only; mutation actions are not provided here."
};

function availableWorkAreas(capabilities: OverviewRoleGuidanceCapabilities): string[] {
  const areas: string[] = [];
  if (capabilities.canReadPatients || capabilities.canRegisterPatients) areas.push("Patient desk");
  if (capabilities.canReadAppointments || capabilities.canPublishAvailability) areas.push("appointment coordination");
  if (capabilities.canReadClinical) areas.push("clinical care");
  if (capabilities.canOpenAdmissions) areas.push("IPD admission requests");
  if (capabilities.canReadQueue) areas.push("queue operations");
  if (capabilities.canReadBilling) areas.push("billing and payments");
  if (capabilities.canReadFacilities) areas.push("facility operations");
  if (capabilities.canReadStaff || capabilities.canManageMemberships) areas.push("staff and team administration");
  return areas;
}

function formatWorkAreas(areas: string[]): string {
  if (areas.length < 2) return areas[0] ?? "";
  return `${areas.slice(0, -1).join(", ")}, and ${areas[areas.length - 1]}`;
}

/**
 * Gives a custom or combined role a useful starting point based on the
 * capability flags already derived from the active, scoped permission set.
 * This is explanatory UI only; API endpoints remain the authorization boundary.
 */
export function getOverviewRoleGuidance(
  primaryRole: string,
  capabilities?: OverviewRoleGuidanceCapabilities
): string {
  if (primaryRole === "PlatformOperator") {
    return "Platform administration is a separate control plane. Do not use tenant-scoped hospital workspaces for platform lifecycle tasks.";
  }

  // Overview always supplies the effective capabilities for the selected
  // membership and hospital context. Prefer that live permission picture over
  // generic copy tied only to a built-in role name; role labels are not grants.
  if (!capabilities) {
    return ROLE_GUIDANCE[primaryRole] ??
      "Choose the workspace that best matches today's task. Shortcuts are determined by your active permissions and are not a count of pending work.";
  }

  const areas = availableWorkAreas(capabilities);
  if (areas.length === 0) {
    return "No task shortcuts are available from the current permissions. Ask an administrator to review your active hospital and department assignments.";
  }

  if (areas.length === 1) {
    const area = areas[0];
    if (area === "Patient desk") {
      return "Use the Patient desk to find or register patients within your selected hospital. Only actions allowed by your active permissions and department scope are shown.";
    }
    if (area === "appointment coordination") {
      return "Use Appointments to coordinate scheduled visits in your selected scope. Booking and other changes remain subject to their individual permissions.";
    }
    if (area === "queue operations") {
      return "Use Queue to review arrivals and continue the permitted department workflow. Queue actions are checked against your active scope.";
    }
    if (area === "clinical care") {
      return "Use Clinical care for permitted encounters. Patient identity, signing, prescribing and admission requests remain subject to separate server-side and clinical-privilege checks.";
    }
    if (area === "IPD admission requests") {
      return "Use IPD admissions to review requests in your assigned hospital scope. Admission decisions and bed placement are separate steps with their own authorization rules.";
    }
    if (area === "billing and payments") {
      return "Use Billing and payments for the invoice, payment and receipt operations assigned to your membership. Each financial action remains separately authorized.";
    }
    if (area === "facility operations") {
      return "Use Facilities to review or manage the structures available in your assigned hospital scope. Read and write actions remain separately permission-controlled.";
    }
    return "Use Staff and access administration only for the actions assigned to your membership. Staff management does not grant clinical privileges.";
  }

  return `Your current permissions cover ${formatWorkAreas(areas)}. Start with the recommended first step below, then choose another task when needed. These shortcuts describe available capabilities, not pending-work counts; every operation remains subject to the selected hospital and department scope and server-side authorization.`;
}
