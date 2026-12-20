import { expect, type Locator, type Page } from "@playwright/test";

export type TaskNavigationGroup =
  | "My work"
  | "Patient journey"
  | "Clinical care"
  | "Hospital operations"
  | "Administration"
  | "Platform";

const groupId: Record<TaskNavigationGroup, string> = {
  "My work": "nav-my-work",
  "Patient journey": "nav-patient-journey",
  "Clinical care": "nav-clinical-care",
  "Hospital operations": "nav-hospital-operations",
  Administration: "nav-administration",
  Platform: "nav-platform"
};

const groupForLink: Record<string, TaskNavigationGroup> = {
  "Today's work": "My work",
  "Patient desk": "Patient journey",
  "Register a patient": "Patient journey",
  Appointments: "Patient journey",
  "Arrival queue": "Patient journey",
  "Clinical worklist": "Clinical care",
  "Admission decisions": "Clinical care",
  "Billing and payments": "Hospital operations",
  "Facility and beds": "Hospital operations",
  "Procurement vendors": "Hospital operations",
  "Staff and providers": "Administration",
  "Patient identifiers": "Administration",
  "Team access": "Administration",
  "Roles and permissions": "Administration",
  "Tenant lifecycle": "Platform"
};

/**
 * Expand a permission-visible task group without changing the active route.
 * Disclosure state is presentation-only; the API remains the authorization boundary.
 */
export async function expandTaskNavigationGroup(
  page: Page,
  group: TaskNavigationGroup
): Promise<void> {
  const toggle = page.locator("#" + groupId[group]);
  await expect(toggle, group + " navigation disclosure must be available").toBeVisible();

  if (await toggle.getAttribute("aria-expanded") !== "true") {
    await toggle.click();
  }

  await expect(toggle, group + " navigation disclosure must be expanded")
    .toHaveAttribute("aria-expanded", "true");
}

/**
 * Expand the group that owns a permission-visible destination and return its link.
 * Call this before positive link visibility, focus, or navigation assertions.
 */
export async function ensureTaskNavigationLinkVisible(
  page: Page,
  label: string
): Promise<Locator> {
  const group = groupForLink[label];
  if (!group) {
    throw new Error("No task navigation group is mapped for link: " + label);
  }

  await expandTaskNavigationGroup(page, group);
  const link = page.getByRole("link", { name: label, exact: true });
  await expect(link, label + " must be visible after expanding " + group).toBeVisible();
  return link;
}
