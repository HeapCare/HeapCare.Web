import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { ensureTaskNavigationLinkVisible } from "./task-navigation";

type BrowserUserCredentials = {
  username: string;
  password: string;
};

type BrowserUserManifest = {
  users?: Record<string, BrowserUserCredentials>;
  tenantAId?: string;
  tenantBId?: string;
  hospitalAId?: string;
  hospitalBId?: string;
};

function loadBrowserUserManifest(): BrowserUserManifest {
  const path = process.env.HEAPCARE_BROWSER_TEST_USER_FILE;
  if (!path) {
    throw new Error("HEAPCARE_BROWSER_TEST_USER_FILE must point to the ephemeral CI user credentials file.");
  }

  return JSON.parse(readFileSync(path, "utf8")) as BrowserUserManifest;
}

async function signInWithKeycloak(
  page: import("@playwright/test").Page,
  credentials: BrowserUserCredentials
): Promise<void> {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
  await page.getByRole("button", { name: "Sign in" }).click();

  await page.waitForURL(url =>
    url.origin === "http://keycloak.localhost:8082" &&
    url.pathname.endsWith("/protocol/openid-connect/auth")
  );
  await expect(page.locator("#kc-form-login")).toBeVisible();
  await page.locator("#username").fill(credentials.username);
  await page.locator("#password").fill(credentials.password);
  await page.locator("#kc-login").click();

  await page.waitForURL(url =>
    url.origin === "http://localhost:8080" &&
    url.pathname === "/"
  );
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
}

const authenticatedRoleCases = [
  { name: "HospitalAdmin", identity: "shared", tenant: "tenantAId" },
  { name: "TenantAdmin", identity: "tenant-a-admin", tenant: "tenantAId" },
  { name: "FacilityManager", identity: "facility-manager", tenant: "tenantAId" },
  { name: "FacilityViewer", identity: "shared", tenant: "tenantBId" },
  { name: "PatientRegistrar", identity: "patient-registrar", tenant: "tenantAId" },
  { name: "ClinicalUser", identity: "clinical-user", tenant: "tenantAId" },
  { name: "PlatformOperator", identity: "platform" }
] as const;

for (const roleCase of authenticatedRoleCases) {
  test("real Keycloak " + roleCase.name + " workspace meets the authenticated shell accessibility baseline", async ({ page, browserName }) => {
    const manifest = loadBrowserUserManifest();
    const credentials = manifest.users?.[roleCase.identity];
    expect(credentials?.username, roleCase.name + " synthetic username must be provisioned").toBeTruthy();
    expect(credentials?.password, roleCase.name + " synthetic password must be provisioned").toBeTruthy();

    await signInWithKeycloak(page, credentials!);

    // PlatformOperator navigation is revealed only after the separate
    // platform-status request resolves. Wait for that authorized group before
    // counting disclosure controls; do not treat the initial loading state as
    // a missing permission or weaken the visible-navigation assertion.
    if (roleCase.name === "PlatformOperator") {
      await expect(
        page.locator("#nav-platform"),
        "PlatformOperator must load its authorized Platform navigation group"
      ).toBeVisible({ timeout: 10_000 });
    }

    if ("tenant" in roleCase) {
      const tenantId = manifest[roleCase.tenant];
      expect(tenantId, roleCase.name + " tenant fixture must be provisioned").toBeTruthy();
      const tenantSelect = page.locator("#tenant-select");
      await expect(tenantSelect).toBeVisible();
      await expect(tenantSelect.locator("option[value='" + tenantId + "']")).toHaveCount(1);
      await tenantSelect.selectOption(tenantId!);
      await expect(tenantSelect).toHaveValue(tenantId!);

      const hospitalId = roleCase.tenant === "tenantAId" ? manifest.hospitalAId : manifest.hospitalBId;
      expect(hospitalId, roleCase.name + " hospital fixture must be provisioned").toBeTruthy();
      await expect(page.locator("#hospital-select")).toHaveValue(hospitalId!);

      // The selected Tenant is the organization; the Hospital is a separate
      // operating context inside it. Do not label a physical Hospital as the org.
      const contextSummary = page.locator(".context-intro");
      const selectedTenantName = (await tenantSelect.locator("option:checked").textContent())?.split(" · ")[0].trim();
      const selectedHospitalName = (await page.locator("#hospital-select option:checked").textContent())?.split(" · ")[0].trim();
      expect(selectedTenantName, roleCase.name + " selected organization label must be available").toBeTruthy();
      expect(selectedHospitalName, roleCase.name + " selected hospital label must be available").toBeTruthy();
      await expect(contextSummary.locator("label")).toHaveText("ACTIVE ORGANIZATION");
      await expect(contextSummary.locator("h2")).toHaveText(selectedTenantName!);
      await expect(contextSummary).toContainText("Hospital: " + selectedHospitalName);
      await expect(contextSummary).toContainText("Role: " + roleCase.name);
    }

    if (roleCase.name === "TenantAdmin") {
      const overview = page.locator("#overview");
      await expect(
        overview,
        "TenantAdmin should land on the task-oriented My work hub"
      ).toBeVisible();

      const administration = overview.getByRole("region", { name: "Hospital setup and access" });
      await expect(administration).toBeVisible();
      await expect(administration.getByText("RECOMMENDED FIRST STEP")).toBeVisible();
      await expect(
        administration.getByRole("link").first(),
        "Team access should be the first recommended TenantAdmin action"
      ).toHaveAccessibleName("Open Team access");
      await expect(administration.getByRole("link", { name: "Open Hospital structure" })).toBeVisible();

      // The Overview should have one role-prioritized shortcut surface; the
      // former Quick access strip duplicated destinations and confused the
      // recommended starting point for first-time hospital users.
      await expect(overview.getByText("QUICK ACCESS")).toHaveCount(0);
      for (const duplicateShortcutName of [
        "Open schedule overview",
        "Open patient flow",
        "Open financial summary",
        "Open patient search",
        "Open workforce directory"
      ]) {
        await expect(overview.getByRole("link", { name: duplicateShortcutName })).toHaveCount(0);
      }
    }

    const documentLanguage = await page.locator("html").getAttribute("lang");
    expect(documentLanguage?.trim(), roleCase.name + " document must declare its content language").toBeTruthy();

    const duplicateIds = await page.locator("[id]").evaluateAll(elements => {
      const counts = new Map<string, number>();
      for (const element of elements) {
        const id = element.id;
        counts.set(id, (counts.get(id) ?? 0) + 1);
      }
      return [...counts.entries()].filter(([, count]) => count > 1).map(([id]) => id).sort();
    });
    expect(duplicateIds, roleCase.name + " document IDs must be unique").toEqual([]);

    const brokenAriaReferences = await page.locator("[aria-labelledby], [aria-describedby]").evaluateAll(elements =>
      elements.flatMap(element =>
        ["aria-labelledby", "aria-describedby"].flatMap(attribute => {
          const value = element.getAttribute(attribute);
          if (!value) return [];
          return value.split(/\s+/).filter(Boolean)
            .filter(id => !document.getElementById(id))
            .map(id => attribute + " references missing #" + id);
        })
      )
    );
    expect(
      brokenAriaReferences,
      roleCase.name + " ARIA label and description references must resolve"
    ).toEqual([]);

    const brokenLabelTargets = await page.locator("label[for]").evaluateAll(elements =>
      elements
        .filter(element => {
          const targetId = element.getAttribute("for");
          return !targetId || !document.getElementById(targetId);
        })
        .map(element => element.outerHTML.slice(0, 180))
    );
    expect(
      brokenLabelTargets,
      roleCase.name + " explicit form label targets must resolve"
    ).toEqual([]);

    const main = page.getByRole("main");
    const missingImageAlt = await main.locator("img:visible:not([alt])").evaluateAll(elements =>
      elements.map(element => element.outerHTML.slice(0, 180))
    );
    expect(
      missingImageAlt,
      roleCase.name + " visible images must declare alt text (empty is allowed for decorative images)"
    ).toEqual([]);

    await expect(main).toHaveCount(1);
    await expect(main).toHaveAttribute("id", "workspace-main");
    await expect(main.locator("h1")).toHaveCount(1);

    const visibleNavigationGroups = page.locator(".sidebar nav .nav-group-toggle:visible");
    const navigationGroupCount = await visibleNavigationGroups.count();
    expect(navigationGroupCount, roleCase.name + " must expose its authorized navigation group").toBeGreaterThan(0);
    for (let index = 0; index < navigationGroupCount; index++) {
      const groupButton = visibleNavigationGroups.nth(index);
      const box = await groupButton.boundingBox();
      const fontSize = await groupButton.evaluate(element => Number.parseFloat(getComputedStyle(element).fontSize));
      expect(box?.height ?? 0, roleCase.name + " navigation disclosure targets must be at least 40 CSS pixels high").toBeGreaterThanOrEqual(40);
      expect(fontSize, roleCase.name + " navigation group labels must be at least 11 CSS pixels").toBeGreaterThanOrEqual(11);
    }

    await page.setViewportSize({ width: 390, height: 844 });
    const visibleNavigationLinks = page.locator(".sidebar nav .nav-group-links a:visible");
    const navigationLinkCount = await visibleNavigationLinks.count();
    expect(navigationLinkCount, roleCase.name + " must expose an authorized navigation destination on mobile").toBeGreaterThan(0);
    for (let index = 0; index < navigationLinkCount; index++) {
      const link = visibleNavigationLinks.nth(index);
      const box = await link.boundingBox();
      const accessibleName = (
        (await link.getAttribute("aria-label")) ?? (await link.innerText())
      ).replace(/\s+/g, " ").trim();
      expect(accessibleName, roleCase.name + " mobile navigation destinations must have an accessible name").not.toBe("");
      expect(box?.height ?? 0, roleCase.name + " mobile navigation links must be at least 40 CSS pixels high").toBeGreaterThanOrEqual(40);
    }

    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    let mobileNavigationFocusVisible = false;
    for (let index = 0; index < 60 && !mobileNavigationFocusVisible; index += 1) {
      await page.keyboard.press("Tab");
      mobileNavigationFocusVisible = await page.evaluate(() => {
        const active = document.activeElement;
        if (!(active instanceof HTMLAnchorElement) || !active.matches(".sidebar nav .nav-group-links a")) return false;
        const group = active.closest(".nav-group-links");
        if (!group || group.hasAttribute("hidden")) return false;
        const style = getComputedStyle(active);
        return active.matches(":focus-visible") &&
          style.outlineStyle !== "none" &&
          Number.parseFloat(style.outlineWidth) >= 2;
      });
    }
    expect(
      mobileNavigationFocusVisible,
      roleCase.name + " must be able to reach a mobile navigation destination with a visible keyboard focus indicator"
    ).toBe(true);

    await page.setViewportSize({ width: 1280, height: 900 });

    if (roleCase.name === "PlatformOperator") {
      await expect(
        main.getByRole("heading", { name: "Tenant lifecycle administration" }),
        "Platform operators should land in the separate platform control plane"
      ).toBeVisible();
    }

    // Journey guides must appear only within the persisted role's authorized workspace.
    if (roleCase.name === "PatientRegistrar") {
      const outpatientJourney = main.getByRole("region", { name: "Outpatient patient journey" });
      await expect(outpatientJourney).toBeVisible();
      await expect(outpatientJourney).toContainText("Patient");
      await expect(outpatientJourney).toContainText("Appointment or walk-in");
      await expect(outpatientJourney).toContainText("Arrival and queue");
      await expect(outpatientJourney).toContainText("Find an existing patient or register a new one");
    }

    if (roleCase.name === "ClinicalUser") {
      const clinicalJourney = main.getByRole("region", { name: "Clinical consultation journey" });
      await expect(clinicalJourney).toBeVisible();
      await expect(clinicalJourney).toContainText("Department worklist");
      await expect(clinicalJourney).toContainText("This list is scoped to the selected department and date.");
      await expect(clinicalJourney).toContainText("does not indicate individual clinician assignment");
      await expect(clinicalJourney).toContainText("Confirm patient identity");
      await expect(clinicalJourney).toContainText("Consultation note");
      await expect(clinicalJourney.locator(".clinical-journey-status")).toHaveText(/^(Select department\/date|Loading work|Work available|No work available|Load failed)$/);
      await expect(clinicalJourney).toContainText("Queue rows never expose patient identity");
    }

    if (roleCase.name === "FacilityViewer") {
      await expect(main.getByRole("region", { name: "Outpatient patient journey" })).toHaveCount(0);
      await expect(main.getByRole("region", { name: "Clinical consultation journey" })).toHaveCount(0);
    }

    // Playwright forced-colors emulation is Chromium-only. The native
    // Windows High Contrast and real assistive-technology checks remain
    // separate manual acceptance items.
    if (browserName === "chromium") {
      await page.emulateMedia({ forcedColors: "active" });
      const forcedColorsActive = await page.evaluate(() =>
        window.matchMedia("(forced-colors: active)").matches
      );
      expect(forcedColorsActive).toBe(true);
    }

    // The skip link must be the first keyboard stop after OIDC sign-in.
    // Check its forced-colors focus style, then verify activation moves focus
    // to main. This executes for each persisted Keycloak role below.
    await page.evaluate(() => {
      // Start keyboard navigation from a deterministic, focusable document
      // root instead of blurring the active element into browser-dependent
      // "no focused element" state.
      document.body.setAttribute("tabindex", "-1");
      document.body.focus();
      if (document.activeElement !== document.body) {
        throw new Error("Could not establish the document body as the keyboard starting point.");
      }
    });
    const skipLink = page.getByRole("link", { name: "Skip to main content" });
    await page.keyboard.press("Tab");
    await expect(skipLink).toBeFocused();
    await page.evaluate(() => document.body.removeAttribute("tabindex"));

    if (browserName === "chromium") {
      const focusStyle = await skipLink.evaluate(element => {
        const style = window.getComputedStyle(element);
        return {
          outlineStyle: style.outlineStyle,
          outlineWidth: Number.parseFloat(style.outlineWidth),
          outlineColor: style.outlineColor
        };
      });
      expect(focusStyle.outlineStyle).not.toBe("none");
      expect(focusStyle.outlineWidth).toBeGreaterThan(0);
      expect(focusStyle.outlineColor).not.toBe("rgba(0, 0, 0, 0)");
    }

    await page.keyboard.press("Enter");
    await expect(main).toBeFocused();

    // Continue keyboard navigation into the authenticated shell. The Sign out
    // action is present for every persisted role; it must be reachable without
    // a pointer and retain a visible forced-colors focus indicator.
    const signOut = page.getByRole("button", { name: "Sign out" });
    let signOutFocused = false;
    for (let index = 0; index < 40 && !signOutFocused; index += 1) {
      await page.keyboard.press("Tab");
      signOutFocused = await signOut.evaluate(element => element === document.activeElement);
    }
    expect(signOutFocused, roleCase.name + " Sign out action must be reachable by keyboard").toBe(true);

    const signOutFocusStyle = await signOut.evaluate(element => {
      const style = window.getComputedStyle(element);
      return {
        focusVisible: element.matches(":focus-visible"),
        outlineStyle: style.outlineStyle,
        outlineWidth: Number.parseFloat(style.outlineWidth),
        outlineColor: style.outlineColor
      };
    });
    expect(signOutFocusStyle.focusVisible, roleCase.name + " Sign out action must expose keyboard focus").toBe(true);
    if (browserName === "chromium") {
      expect(signOutFocusStyle.outlineStyle).not.toBe("none");
      expect(signOutFocusStyle.outlineWidth).toBeGreaterThan(0);
      expect(signOutFocusStyle.outlineColor).not.toBe("rgba(0, 0, 0, 0)");
    }

    // Check the authenticated workspace at the same narrow widths used by the
    // public shell baseline; hidden modules must not force page-level overflow.
    for (const width of [768, 375, 320]) {
      await page.setViewportSize({ width, height: 812 });
      const dimensions = await page.evaluate(() => ({
        viewport: document.documentElement.clientWidth,
        document: Math.max(
          document.documentElement.scrollWidth,
          document.body.scrollWidth
        )
      }));

      expect(
        dimensions.document,
        roleCase.name + " authenticated workspace has horizontal overflow at " + width + "px"
      ).toBeLessThanOrEqual(dimensions.viewport);
    }

    // Run semantic checks against the real authenticated workspace rendered for
    // this persisted role, not only the public shell or a mocked permission set.
    const unnamedControls = await main.locator("button:visible, a[href]:visible").evaluateAll(elements =>
      elements
        .filter(element =>
          !element.getAttribute("aria-label") &&
          !element.getAttribute("aria-labelledby") &&
          !element.getAttribute("title") &&
          !(element.textContent ?? "").trim() &&
          !element.querySelector("img[alt]")
        )
        .map(element => element.outerHTML.slice(0, 180))
    );
    expect(
      unnamedControls,
      roleCase.name + " authenticated workspace controls must expose accessible names"
    ).toEqual([]);

    const unlabeledFields = await main.locator("input:visible, select:visible, textarea:visible").evaluateAll(elements =>
      elements
        .filter(element =>
          !((element as HTMLInputElement).labels?.length) &&
          !element.getAttribute("aria-label") &&
          !element.getAttribute("aria-labelledby")
        )
        .map(element => element.outerHTML.slice(0, 180))
    );
    expect(
      unlabeledFields,
      roleCase.name + " authenticated workspace fields must expose programmatic labels"
    ).toEqual([]);
  });
}

// Exercise the persisted role-management workspace against the real Keycloak,
// API and PostgreSQL stack. The Local fixture creates this tenant-A administrator
// before Playwright starts and removes the entire environment after the run.
test("real Keycloak HospitalAdmin can create, edit and manage a custom tenant role", async ({ page, browserName }) => {
  test.skip(
    browserName !== "chromium",
    "This role lifecycle test mutates the shared synthetic tenant database and runs only on Chromium."
  );

  const manifest = loadBrowserUserManifest();
  const credentials = manifest.users?.["shared"];
  const tenantId = manifest.tenantAId;

  expect(credentials?.username, "HospitalAdmin username must be provisioned").toBeTruthy();
  expect(credentials?.password, "HospitalAdmin password must be provisioned").toBeTruthy();
  expect(tenantId, "tenant A fixture must be provisioned").toBeTruthy();

  await signInWithKeycloak(page, credentials!);

  const tenantSelect = page.locator("#tenant-select");
  await expect(tenantSelect.locator("option[value='" + tenantId + "']")).toHaveCount(1);
  await tenantSelect.selectOption(tenantId!);
  await expect(tenantSelect).toHaveValue(tenantId!);

  const roleNavigation = await ensureTaskNavigationLinkVisible(page, "Roles and permissions");
  await expect(roleNavigation).toBeVisible();
  await roleNavigation.click();
  await expect(page.locator("#tenant-roles").getByRole("heading", { name: "Roles and permissions" })).toBeVisible();
  await expect(page.locator("article.tenant-role-card").filter({ hasText: "CI Identity Reader Custom" })).toBeVisible();

  const roleName = "CI Browser Role Manager";
  const createRole = page.getByRole("button", { name: "Create custom role" });
  await createRole.focus();
  await expect(createRole).toBeFocused();
  await page.keyboard.press("Enter");
  await page.getByLabel("Role name *").fill(roleName);
  await page.getByLabel("Description *").fill("Created through the real Keycloak role workspace.");
  const viewFacilityPermission = page.getByLabel(/View facility structure/);
  await viewFacilityPermission.focus();
  await page.keyboard.press("Space");
  await expect(viewFacilityPermission).toBeChecked();
  await page.getByLabel("Reason for this change *").fill("Verify browser-based custom role creation.");
  const createRoleSubmit = page.getByRole("button", { name: "Create role" });
  await createRoleSubmit.focus();
  await page.keyboard.press("Enter");

  await expect(
    page.getByRole("status").filter({ hasText: "Custom role created." })
  ).toBeVisible();
  const roleCard = page.locator("article.tenant-role-card").filter({ hasText: roleName });
  await expect(roleCard).toBeVisible();
  await expect(roleCard.locator(".membership-status")).toHaveText("Active");

  const editRole = roleCard.getByRole("button", { name: "Edit role" });
  await editRole.focus();
  await page.keyboard.press("Enter");
  const createFacilityPermission = page.getByLabel(/Create and update facilities/);
  await createFacilityPermission.focus();
  await page.keyboard.press("Space");
  await expect(createFacilityPermission).toBeChecked();
  await page.getByLabel("Reason for this change *").fill("Verify browser-based custom role permission update.");
  const saveRole = page.getByRole("button", { name: "Save role changes" });
  await saveRole.focus();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("status").filter({ hasText: "Role permissions updated." })
  ).toBeVisible();
  await expect(roleCard).toContainText("Create and update facilities");

  const deactivateRole = roleCard.getByRole("button", { name: "Deactivate" });
  await deactivateRole.focus();
  await page.keyboard.press("Enter");
  let confirmation = roleCard.getByRole("group", {
    name: roleName + " lifecycle confirmation"
  });
  await confirmation.getByLabel("Reason *").fill("Verify browser-based custom role deactivation.");
  const confirmDeactivate = confirmation.getByRole("button", { name: "Confirm deactivation" });
  await confirmDeactivate.focus();
  await page.keyboard.press("Enter");
  await expect(roleCard.locator(".membership-status")).toHaveText("Inactive");

  const reactivateRole = roleCard.getByRole("button", { name: "Reactivate" });
  await reactivateRole.focus();
  await page.keyboard.press("Enter");
  confirmation = roleCard.getByRole("group", {
    name: roleName + " lifecycle confirmation"
  });
  await confirmation.getByLabel("Reason *").fill("Verify browser-based custom role reactivation.");
  const confirmReactivate = confirmation.getByRole("button", { name: "Confirm reactivation" });
  await confirmReactivate.focus();
  await page.keyboard.press("Enter");
  await expect(roleCard.locator(".membership-status")).toHaveText("Active");
});
