export function getOverviewRoleGuidance(primaryRole: string): string {
  switch (primaryRole) {
    case "PatientRegistrar":
      return "Use the Patient journey shortcuts to find or register patients, arrange visits and follow the department queue. Only actions allowed by your selected hospital and department are shown.";
    case "ClinicalUser":
      return "Use Clinical care to review permitted encounters and continue consultation work. Patient identity, signing and prescribing remain subject to server-side access and clinical-privilege checks.";
    case "HospitalAdmin":
      return "Start by reviewing hospital readiness, then use the administration and operations areas needed for daily coordination. Each link remains limited to your assigned scope.";
    case "FacilityManager":
      return "Start with the facility structure and operational setup for your assigned hospital. Staff and other controls appear only when your membership allows them.";
    case "FacilityViewer":
      return "Use this workspace to review facility structure and available operational summaries. Your current access is read-only; mutation actions are not provided here.";
    case "PlatformOperator":
      return "Platform administration is a separate control plane. Do not use tenant-scoped hospital workspaces for platform lifecycle tasks.";
    default:
      return "Choose the workspace that best matches today's task. Shortcuts are determined by your active permissions and are not a count of pending work.";
  }
}
