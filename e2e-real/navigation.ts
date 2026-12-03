import { expect, type Page } from "@playwright/test";

/**
 * Open each navigation disclosure that the signed-in membership is allowed
 * to see. The app continues to hide unauthorized groups and links; this helper
 * only makes permitted destinations visible for the following browser step.
 */
export async function expandAvailableNavigationGroups(page: Page): Promise<void> {
  const navigation = page.getByRole("navigation", { name: "Primary navigation" });
  await expect(navigation).toBeVisible();
  const toggles = navigation.locator(".nav-group-toggle");
  const count = await toggles.count();

  for (let index = 0; index < count; index += 1) {
    const toggle = toggles.nth(index);
    if (await toggle.getAttribute("aria-expanded") === "false") {
      await toggle.click();
      await expect(toggle).toHaveAttribute("aria-expanded", "true");
    }
  }
}
