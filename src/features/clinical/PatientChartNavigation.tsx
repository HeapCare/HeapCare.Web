export type PatientChartSection = "consultation" | "visits" | "prescriptions";

interface PatientChartNavigationProps {
  activeSection: PatientChartSection;
  onChange: (section: PatientChartSection) => void;
  canViewVisits: boolean;
  canViewPrescriptions: boolean;
}

const SECTION_LABELS: Record<PatientChartSection, string> = {
  consultation: "Current consultation",
  visits: "Visit history",
  prescriptions: "Prescriptions"
};

/**
 * Navigation between existing Patient Chart sections. The component only
 * receives visibility decisions already derived from effective permissions;
 * API authorization remains authoritative for every underlying read/write.
 */
export function PatientChartNavigation({
  activeSection,
  onChange,
  canViewVisits,
  canViewPrescriptions
}: PatientChartNavigationProps) {
  const sections: PatientChartSection[] = [
    "consultation",
    ...(canViewVisits ? ["visits" as const] : []),
    ...(canViewPrescriptions ? ["prescriptions" as const] : [])
  ];

  return (
    <nav className="patient-chart-section-navigation" aria-label="Patient Chart sections">
      {sections.map(section => (
        <button
          key={section}
          type="button"
          aria-pressed={activeSection === section}
          className={activeSection === section ? "patient-chart-section-selected" : undefined}
          onClick={() => onChange(section)}
        >
          {SECTION_LABELS[section]}
        </button>
      ))}
    </nav>
  );
}
