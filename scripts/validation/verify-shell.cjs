"use strict";

const assert = require("node:assert/strict");
const { expect } = require("@playwright/test");

const {
  resolveBaseURL,
  verifyApplication,
  launchValidationBrowser,
  verifyBrowserIdentity,
  observePageHealth,
  verifyScenarioCounts,
} = require("./browser-runtime.cjs");

const { runIsolatedAccessibility } = require("./accessibility-runner.cjs");

/* ==================================================
   VALIDATION CONFIGURATION
================================================== */

const SUITE_NAME = "SHELL";

const EXPECTED_SCENARIOS = 30;

const BASE_URL = resolveBaseURL();

const TIMEOUT = 8000;

const SIDEBAR_STORAGE_KEY = "upetha-portfolio-sidebar";

const GITHUB_URL = "https://github.com/upethalaksiluni";

const VIEWPORTS = [320, 375, 390, 430, 768, 1023, 1024, 1280, 1366, 1440, 1920];

const MOBILE_VIEWPORT = {
  width: 390,
  height: 844,
};

const DESKTOP_VIEWPORT = {
  width: 1440,
  height: 900,
};

const results = [];

let browser;

let suiteIdentity;

expect.configure({
  timeout: TIMEOUT,
});

/* ==================================================
   LOGGING
================================================== */

function heading(title) {
  console.log("");
  console.log("========================================");
  console.log(title);
  console.log("========================================");
}

/* ==================================================
   APPLICATION LOCATORS
================================================== */

function sidebar(page) {
  return page.locator(".portfolio-sidebar");
}

function desktopNavigation(page) {
  return page.locator("#portfolio-desktop-navigation");
}

function mobileDialog(page) {
  return page.locator("#portfolio-mobile-navigation");
}

function mobileMenuButton(page) {
  return page.getByRole("button", {
    name: "Open navigation menu",
    exact: true,
  });
}

function closeMenuButton(page) {
  return mobileDialog(page).getByRole("button", {
    name: "Close navigation menu",
    exact: true,
  });
}

/* ==================================================
   APPLICATION READINESS
================================================== */

async function waitForHydration(page) {
  await expect(page.locator('.theme-switcher[data-hydrated="true"]')).toBeVisible({
    timeout: TIMEOUT,
  });
}

async function openApplication(page) {
  const response = await page.goto(BASE_URL, {
    waitUntil: "domcontentloaded",
  });

  assert.ok(response, "Homepage navigation did not return a response.");

  const status = response.status();

  assert.ok(
    status === 200 || status === 304,
    `Homepage returned unexpected HTTP status ${status}.`,
  );

  await waitForHydration(page);
}

/* ==================================================
   BROWSER CONTEXT
================================================== */

async function createContext(options = {}) {
  assert.ok(browser, "Validation browser is unavailable.");

  const context = await browser.newContext({
    viewport: DESKTOP_VIEWPORT,
    colorScheme: "dark",
    ...options,
  });

  context.setDefaultTimeout(TIMEOUT);

  context.setDefaultNavigationTimeout(TIMEOUT);

  return context;
}

/* ==================================================
   PAGE HEALTH MONITORING
================================================== */

function monitorContext(context, scenarioId = "") {
  const monitoredPages = new Map();

  const runtimeErrors = [];

  function monitorPage(page) {
    if (monitoredPages.has(page)) {
      return;
    }

    const health = observePageHealth(page);

    monitoredPages.set(page, health);

    page.on("pageerror", (error) => {
      runtimeErrors.push(error.message);
    });

    page.on("console", (message) => {
      if (message.type() !== "error") {
        return;
      }

      const text = message.text();
      const location = message.location();

      const expectedMissingURL = new URL("/shell-validation-not-found", BASE_URL).href;

      const expected404 =
        scenarioId === "SH-030" &&
        location.url === expectedMissingURL &&
        /^(Failed to load resource: )?the server responded with a status of 404 \(Not Found\)$/i.test(
          text,
        );

      if (expected404) {
        console.log(`      Expected 404 console diagnostic: ${text}`);
        return;
      }

      runtimeErrors.push(`${text} | URL: ${location.url || "unknown"}`);
    });
  }

  context.on("page", monitorPage);

  for (const page of context.pages()) {
    monitorPage(page);
  }

  function assertHealthy() {
    assert.ok(monitoredPages.size > 0, "No browser pages were monitored.");

    for (const health of monitoredPages.values()) {
      health.assertHealthy();
    }
  }

  return {
    runtimeErrors,
    assertHealthy,
    monitorPage,
  };
}

/* ==================================================
   APPLICATION SHELL PREFLIGHT
================================================== */

async function verifyShellPreflight() {
  const context = await createContext();

  const monitoring = monitorContext(context);

  try {
    const page = await context.newPage();

    monitoring.monitorPage(page);

    await openApplication(page);

    await expect(
      page.getByRole("heading", {
        name: "Upetha Laksiluni",
        exact: true,
      }),
    ).toBeVisible();

    await expect(page.locator(".portfolio-app-shell")).toBeVisible();

    await expect(page.locator(".portfolio-header")).toBeVisible();

    await expect(page.locator("main#main-content")).toHaveCount(1);

    await expect(sidebar(page)).toBeVisible();

    monitoring.assertHealthy();

    assert.equal(monitoring.runtimeErrors.length, 0, monitoring.runtimeErrors.join("\n"));

    console.log("PASS: Portfolio homepage loaded.");

    console.log("PASS: Application shell available.");

    console.log("PASS: Theme hydration completed.");

    console.log("PASS: Preflight page health.");
  } finally {
    await context.close();
  }
}

/* ==================================================
   MOBILE NAVIGATION HELPERS
================================================== */

async function openMobileDrawer(page) {
  await page.setViewportSize(MOBILE_VIEWPORT);

  await expect(mobileMenuButton(page)).toBeVisible();

  await mobileMenuButton(page).click();

  await expect(mobileDialog(page)).toHaveAttribute("open", "");

  await expect(mobileDialog(page)).toBeVisible();
}

async function expectDrawerClosed(page) {
  await expect(mobileDialog(page)).toBeHidden();

  await expect(mobileMenuButton(page)).toHaveAttribute("aria-expanded", "false");
}

/* ==================================================
   THEME HELPERS
================================================== */

async function selectTheme(page, theme) {
  await page
    .getByRole("button", {
      name: theme,
      exact: true,
    })
    .click();

  await expect(page.locator("html")).toHaveAttribute("data-theme", theme.toLowerCase());
}

/* ==================================================
   RESPONSIVE LAYOUT HELPERS
================================================== */

async function expectSidebarWidth(page, expectedWidth) {
  await expect
    .poll(
      async () => {
        const bounds = await sidebar(page).boundingBox();

        return Math.round(bounds?.width ?? 0);
      },
      {
        timeout: TIMEOUT,
      },
    )
    .toBe(expectedWidth);
}

async function expectNoOverflow(page) {
  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,

    document: document.documentElement.scrollWidth,
  }));

  assert.ok(dimensions.viewport > 0, "Invalid viewport dimensions.");

  assert.ok(
    dimensions.document <= dimensions.viewport + 1,

    `Horizontal overflow: ${dimensions.document}px / ${dimensions.viewport}px`,
  );

  return dimensions;
}

/* ==================================================
   ISOLATED ACCESSIBILITY INTEGRATION
================================================== */

async function runAccessibilityAudit(page, scenarioId) {
  const activeBrowser = page.context().browser();

  assert.ok(activeBrowser, "Unable to determine the active browser.");

  const identity = verifyBrowserIdentity(activeBrowser, suiteIdentity.engine);

  const result = runIsolatedAccessibility(identity.engine, scenarioId);

  assert.equal(result.browser, identity.engine);

  assert.equal(result.scenario, scenarioId);

  assert.equal(result.status, "PASS");

  assert.equal(result.violations, 0);

  assert.equal(result.exitCode, 0);

  console.log(`      Accessibility accepted: ${scenarioId} | ${identity.engine}`);
}

/* ==================================================
   ISOLATED SCENARIO RUNNER
================================================== */

async function runTest(id, description, callback) {
  let context;

  let page;

  let monitoring;

  let failure;

  try {
    context = await createContext();

    monitoring = monitorContext(context, id);

    page = await context.newPage();

    monitoring.monitorPage(page);

    await openApplication(page);

    await callback({
      page,
      context,
      runtimeErrors: monitoring.runtimeErrors,
    });

    monitoring.assertHealthy();

    /*
     * Every scenario must reject unexpected console errors.
     * Only the explicitly classified 404 diagnostic is excluded.
     */
    assert.equal(monitoring.runtimeErrors.length, 0, monitoring.runtimeErrors.join("\n"));
  } catch (error) {
    failure = error;

    console.log(`      ${error.message}`);

    if (page && !page.isClosed()) {
      try {
        const diagnostics = await page.evaluate(() => ({
          viewport: window.innerWidth,

          documentWidth: document.documentElement.scrollWidth,

          theme: document.documentElement.getAttribute("data-theme"),

          sidebarCollapsed: document
            .querySelector(".portfolio-sidebar")
            ?.getAttribute("data-collapsed"),

          drawerOpen: document.querySelector("#portfolio-mobile-navigation")?.open,

          bodyOverflow: document.body.style.overflow,

          rootOverflow: document.documentElement.style.overflow,

          focusedElement: document.activeElement?.outerHTML.slice(0, 500),

          sidebarPreference: localStorage.getItem("upetha-portfolio-sidebar"),
        }));

        console.log("      Browser diagnostics:", JSON.stringify(diagnostics));
      } catch (diagnosticError) {
        console.log("      Diagnostics unavailable:", diagnosticError.message);
      }
    }

    console.log("      Runtime errors:", JSON.stringify(monitoring?.runtimeErrors ?? []));
  } finally {
    if (context) {
      try {
        await context.close();
      } catch (cleanupError) {
        console.log("      Context cleanup failed:", cleanupError.message);

        failure = failure || cleanupError;
      }
    }
  }

  if (failure) {
    results.push({
      id,
      description,
      passed: false,
      error: failure.message,
    });

    console.log(`FAIL: ${id} | ${description}`);

    return;
  }

  results.push({
    id,
    description,
    passed: true,
  });

  console.log(`PASS: ${id} | ${description}`);
}

/* ==================================================
   BROWSER CLEANUP
================================================== */

async function closeValidationBrowser() {
  if (!browser) {
    return;
  }

  await browser.close();

  browser = undefined;

  console.log("PASS: Validation browser closed.");
}

/* ==================================================
   MAIN VALIDATION
================================================== */

async function main() {
  heading("PORTFOLIO APPLICATION SHELL VALIDATION");

  console.log(`Generated: ${new Date().toISOString()}`);

  console.log(`Target: ${BASE_URL}`);

  console.log(`Operation timeout: ${TIMEOUT}ms`);

  console.log(`Suite: ${SUITE_NAME}`);

  console.log(`Expected scenarios: ${EXPECTED_SCENARIOS}`);

  /* ----------------------------------------------
     1. ENVIRONMENT PREFLIGHT
  ---------------------------------------------- */

  heading("1. ENVIRONMENT PREFLIGHT");

  await verifyApplication(BASE_URL);

  browser = await launchValidationBrowser();

  suiteIdentity = verifyBrowserIdentity(browser);

  console.log(`PASS: ${suiteIdentity.engine} launched successfully.`);

  await verifyShellPreflight();

  /* ----------------------------------------------
     2. DESKTOP APPLICATION SHELL
  ---------------------------------------------- */

  heading("2. DESKTOP APPLICATION SHELL");

  await runTest("SH-001", "Application shell and landmarks", async ({ page }) => {
    await expect(page.locator(".portfolio-app-shell")).toBeVisible();

    await expect(page.locator(".portfolio-header")).toBeVisible();

    await expect(page.locator("main#main-content")).toHaveCount(1);

    await expect(page.locator(".portfolio-footer")).toHaveCount(1);

    await expect(sidebar(page)).toBeVisible();
  });

  await runTest("SH-002", "Default expanded desktop sidebar", async ({ page }) => {
    await expect(sidebar(page)).toHaveAttribute("data-collapsed", "false");

    await expectSidebarWidth(page, 260);

    await expect(
      page.getByRole("button", {
        name: "Collapse sidebar",
        exact: true,
      }),
    ).toBeVisible();
  });

  await runTest("SH-003", "Desktop sidebar collapse", async ({ page }) => {
    await page
      .getByRole("button", {
        name: "Collapse sidebar",
        exact: true,
      })
      .click();

    await expect(sidebar(page)).toHaveAttribute("data-collapsed", "true");

    await expectSidebarWidth(page, 72);

    await expect(
      page.getByRole("button", {
        name: "Expand sidebar",
        exact: true,
      }),
    ).toHaveAttribute("aria-expanded", "false");
  });

  await runTest("SH-004", "Desktop sidebar expansion", async ({ page }) => {
    await page
      .getByRole("button", {
        name: "Collapse sidebar",
        exact: true,
      })
      .click();

    await page
      .getByRole("button", {
        name: "Expand sidebar",
        exact: true,
      })
      .click();

    await expect(sidebar(page)).toHaveAttribute("data-collapsed", "false");

    await expectSidebarWidth(page, 260);
  });

  await runTest("SH-005", "Sidebar persistence after refresh", async ({ page }) => {
    await page
      .getByRole("button", {
        name: "Collapse sidebar",
        exact: true,
      })
      .click();

    const stored = await page.evaluate(
      (key) => localStorage.getItem(key),

      SIDEBAR_STORAGE_KEY,
    );

    assert.equal(stored, "collapsed");

    await page.reload({
      waitUntil: "domcontentloaded",
    });

    await waitForHydration(page);

    await expect(sidebar(page)).toHaveAttribute("data-collapsed", "true");

    await expectSidebarWidth(page, 72);
  });

  await runTest("SH-006", "Sidebar cross-tab synchronization", async ({ page, context }) => {
    const secondPage = await context.newPage();

    try {
      await openApplication(secondPage);

      await page
        .getByRole("button", {
          name: "Collapse sidebar",
          exact: true,
        })
        .click();

      await expect(sidebar(secondPage)).toHaveAttribute("data-collapsed", "true");

      await secondPage
        .getByRole("button", {
          name: "Expand sidebar",
          exact: true,
        })
        .click();

      await expect(sidebar(page)).toHaveAttribute("data-collapsed", "false");
    } finally {
      await secondPage.close();
    }
  });

  await runTest("SH-007", "Active Home navigation", async ({ page }) => {
    const home = desktopNavigation(page).getByRole("link", {
      name: "Home",
      exact: true,
    });

    await expect(home).toHaveAttribute("aria-current", "page");

    await expect(home).toHaveAttribute("data-active", "true");
  });

  await runTest("SH-008", "Navigation group completeness", async ({ page }) => {
    const groups = ["overview", "engineering", "professional", "connect"];

    for (const group of groups) {
      await expect(desktopNavigation(page).locator(`[data-group="${group}"]`)).toHaveCount(1);
    }

    await expect(desktopNavigation(page).locator(".navigation-item")).toHaveCount(14);
  });

  await runTest("SH-009", "Planned routes remain non-interactive", async ({ page }) => {
    const planned = desktopNavigation(page).locator(".navigation-item-unavailable");

    await expect(planned).toHaveCount(13);

    for (const item of await planned.all()) {
      await expect(item).toHaveAttribute("aria-disabled", "true");

      assert.equal(await item.getAttribute("href"), null);

      assert.equal(await item.evaluate((element) => element.tabIndex), -1);
    }
  });

  /* ----------------------------------------------
     3. MOBILE NAVIGATION
  ---------------------------------------------- */

  heading("3. MOBILE NAVIGATION");

  await runTest("SH-010", "Mobile navigation visibility", async ({ page }) => {
    await page.setViewportSize(MOBILE_VIEWPORT);

    await expect(sidebar(page)).toBeHidden();

    await expect(mobileMenuButton(page)).toBeVisible();

    await expectDrawerClosed(page);
  });

  await runTest("SH-011", "Mobile drawer opening", async ({ page }) => {
    await openMobileDrawer(page);

    await expect(mobileMenuButton(page)).toHaveAttribute("aria-expanded", "true");

    await expect(
      mobileDialog(page).getByRole("navigation", {
        name: "Mobile primary navigation",
      }),
    ).toBeVisible();
  });

  await runTest("SH-012", "Mobile drawer close button", async ({ page }) => {
    await openMobileDrawer(page);

    await closeMenuButton(page).click();

    await expectDrawerClosed(page);
  });

  await runTest("SH-013", "Escape-key drawer dismissal", async ({ page }) => {
    await openMobileDrawer(page);

    await page.keyboard.press("Escape");

    await expectDrawerClosed(page);
  });

  await runTest("SH-014", "Backdrop drawer dismissal", async ({ page }) => {
    await openMobileDrawer(page);

    const bounds = await mobileDialog(page).boundingBox();

    assert.ok(bounds, "Drawer bounds unavailable.");

    const viewport = page.viewportSize();

    assert.ok(viewport, "Viewport unavailable.");

    assert.ok(bounds.x + bounds.width < viewport.width, "No visible backdrop area.");

    const x = (bounds.x + bounds.width + viewport.width) / 2;

    await page.mouse.click(x, viewport.height / 2);

    await expectDrawerClosed(page);
  });

  await runTest("SH-015", "Scroll locking and restoration", async ({ page }) => {
    const original = await page.evaluate(() => ({
      body: document.body.style.overflow,

      root: document.documentElement.style.overflow,
    }));

    await openMobileDrawer(page);

    const locked = await page.evaluate(() => ({
      body: document.body.style.overflow,

      root: document.documentElement.style.overflow,
    }));

    assert.equal(locked.body, "hidden");

    assert.equal(locked.root, "hidden");

    await closeMenuButton(page).click();

    await expectDrawerClosed(page);

    await expect
      .poll(() =>
        page.evaluate(() => ({
          body: document.body.style.overflow,

          root: document.documentElement.style.overflow,
        })),
      )
      .toEqual(original);
  });

  await runTest("SH-016", "Keyboard focus containment", async ({ page }) => {
    await openMobileDrawer(page);

    await expect(closeMenuButton(page)).toBeFocused();

    for (let index = 0; index < 12; index++) {
      await page.keyboard.press("Tab");

      const focusInside = await page.evaluate(() => {
        const dialog = document.querySelector("#portfolio-mobile-navigation");

        return dialog?.contains(document.activeElement);
      });

      assert.ok(focusInside, `Focus escaped drawer at Tab ${index + 1}.`);
    }

    for (let index = 0; index < 6; index++) {
      await page.keyboard.press("Shift+Tab");

      assert.ok(
        await page.evaluate(() =>
          document.querySelector("#portfolio-mobile-navigation")?.contains(document.activeElement),
        ),

        "Focus escaped drawer during reverse navigation.",
      );
    }
  });

  await runTest("SH-017", "Focus restoration after closure", async ({ page }) => {
    await page.setViewportSize(MOBILE_VIEWPORT);

    await mobileMenuButton(page).focus();

    await page.keyboard.press("Enter");

    await expect(mobileDialog(page)).toBeVisible();

    await page.keyboard.press("Escape");

    await expectDrawerClosed(page);

    await expect(mobileMenuButton(page)).toBeFocused();
  });

  await runTest("SH-018", "Mobile-to-desktop transition", async ({ page }) => {
    await openMobileDrawer(page);

    await page.setViewportSize(DESKTOP_VIEWPORT);

    await expect(mobileDialog(page)).toBeHidden();

    await expect(sidebar(page)).toBeVisible();

    await expect(mobileMenuButton(page)).toBeHidden();

    await expect.poll(() => page.evaluate(() => document.body.style.overflow)).not.toBe("hidden");
  });

  await runTest("SH-019", "Mobile Home navigation", async ({ page }) => {
    await openMobileDrawer(page);

    const home = mobileDialog(page)
      .getByRole("navigation", {
        name: "Mobile primary navigation",
      })
      .getByRole("link", {
        name: "Home",
        exact: true,
      });

    await home.click();

    await expectDrawerClosed(page);

    assert.equal(new URL(page.url()).pathname, "/");
  });

  /* ----------------------------------------------
     4. RESPONSIVE LAYOUT
  ---------------------------------------------- */

  heading("4. RESPONSIVE LAYOUT");

  await runTest("SH-020", "Responsive horizontal overflow", async ({ page }) => {
    for (const width of VIEWPORTS) {
      await page.setViewportSize({
        width,
        height: 900,
      });

      const dimensions = await expectNoOverflow(page);

      console.log(`      ${width}px: ${dimensions.document}px document width`);
    }
  });

  await runTest("SH-021", "Responsive sidebar breakpoint", async ({ page }) => {
    await page.setViewportSize({
      width: 1023,
      height: 900,
    });

    await expect(sidebar(page)).toBeHidden();

    await expect(mobileMenuButton(page)).toBeVisible();

    await page.setViewportSize({
      width: 1024,
      height: 900,
    });

    await expect(sidebar(page)).toBeVisible();

    await expect(mobileMenuButton(page)).toBeHidden();
  });

  /* ----------------------------------------------
     5. ACCESSIBILITY AND LINKS
  ---------------------------------------------- */

  heading("5. ACCESSIBILITY AND LINKS");

  await runTest("SH-022", "Skip-to-content keyboard navigation", async ({ page }) => {
    await page.keyboard.press("Tab");

    const skipLink = page.getByRole("link", {
      name: "Skip to main content",
      exact: true,
    });

    await expect(skipLink).toBeFocused();

    await page.keyboard.press("Enter");

    await expect(page.locator("#main-content")).toBeFocused();
  });

  await runTest("SH-023", "External GitHub link security", async ({ page }) => {
    const links = page.locator(`a[href="${GITHUB_URL}"]`);

    assert.ok((await links.count()) >= 3, "Expected GitHub links in sidebar, main and footer.");

    for (const link of await links.all()) {
      await expect(link).toHaveAttribute("target", "_blank");

      const rel = (await link.getAttribute("rel")) || "";

      const tokens = rel.split(/\s+/);

      assert.ok(tokens.includes("noopener"));

      assert.ok(tokens.includes("noreferrer"));
    }
  });

  await runTest("SH-024", "Footer visibility and structure", async ({ page }) => {
    const footer = page.locator(".portfolio-footer");

    await footer.scrollIntoViewIfNeeded();

    await expect(footer).toBeVisible();

    await expect(
      footer.getByText("Engineering Intelligence", {
        exact: true,
      }),
    ).toBeVisible();

    await expect(footer.locator(`a[href="${GITHUB_URL}"]`)).toHaveCount(1);
  });

  await runTest("SH-025", "Light theme accessibility", async ({ page }) => {
    await selectTheme(page, "Light");

    await runAccessibilityAudit(page, "SH-025");
  });

  await runTest("SH-026", "Dark theme accessibility", async ({ page }) => {
    await selectTheme(page, "Dark");

    await runAccessibilityAudit(page, "SH-026");
  });

  await runTest("SH-027", "Mobile drawer accessibility", async ({ page }) => {
    await openMobileDrawer(page);

    await runAccessibilityAudit(page, "SH-027");
  });

  /* ----------------------------------------------
     6. STABILITY AND COMPATIBILITY
  ---------------------------------------------- */

  heading("6. STABILITY AND COMPATIBILITY");

  await runTest("SH-028", "Reduced-motion compatibility", async ({ page }) => {
    await page.emulateMedia({
      reducedMotion: "reduce",
    });

    await openMobileDrawer(page);

    const durations = await mobileDialog(page).evaluate((element) => {
      const style = getComputedStyle(element);

      return [style.animationDuration, style.transitionDuration];
    });

    for (const duration of durations) {
      const milliseconds = duration.split(",").map((value) => {
        const item = value.trim();

        return item.endsWith("ms") ? parseFloat(item) : parseFloat(item) * 1000;
      });

      assert.ok(
        milliseconds.every((value) => Number.isFinite(value) && value <= 1),

        `Unexpected motion duration: ${duration}`,
      );
    }

    await closeMenuButton(page).click();

    await expectDrawerClosed(page);
  });

  await runTest("SH-029", "Homepage runtime stability", async ({ page, runtimeErrors }) => {
    await page
      .getByRole("button", {
        name: "Collapse sidebar",
        exact: true,
      })
      .click();

    await page
      .getByRole("button", {
        name: "Expand sidebar",
        exact: true,
      })
      .click();

    await selectTheme(page, "Light");

    await openMobileDrawer(page);

    await closeMenuButton(page).click();

    await expectDrawerClosed(page);

    await selectTheme(page, "Dark");

    assert.equal(runtimeErrors.length, 0, runtimeErrors.join("\n"));
  });

  await runTest("SH-030", "Custom 404 application shell", async ({ page }) => {
    const missingURL = new URL("/shell-validation-not-found", BASE_URL);

    const response = await page.goto(missingURL.href, {
      waitUntil: "domcontentloaded",
    });

    assert.equal(response?.status(), 404);

    await expect(
      page.getByRole("heading", {
        name: /page not found/i,
      }),
    ).toBeVisible();

    await expect(page.locator(".portfolio-header")).toBeVisible();

    await expect(sidebar(page)).toBeVisible();

    await expect(page.locator(".portfolio-footer")).toHaveCount(1);

    await expect(page.locator("main#main-content")).toHaveCount(1);

    await waitForHydration(page);

    const recoveryLink = page.getByRole("link", {
      name: "Back to Home",
      exact: true,
    });

    await expect(recoveryLink).toBeVisible();
    await expect(recoveryLink).toBeEnabled();
    await expect(recoveryLink).toHaveAttribute("href", "/");

    console.log("      Expected HTTP 404 response verified.");

    await recoveryLink.click();

    await expect(page).toHaveURL(new URL("/", BASE_URL).href);

    await expect(
      page.getByRole("heading", {
        name: "Upetha Laksiluni",
        exact: true,
      }),
    ).toBeVisible();

    await waitForHydration(page);

    await expect(page.locator(".portfolio-header")).toBeVisible();

    await expect(page.locator(".portfolio-footer")).toHaveCount(1);

    console.log("      Recovery navigation and homepage hydration verified.");
  });

  /* ----------------------------------------------
     7. FINAL ACCEPTANCE SUMMARY
  ---------------------------------------------- */

  heading("7. FINAL SHELL VALIDATION SUMMARY");

  const passed = results.filter((result) => result.passed).length;

  const failed = results.length - passed;

  const passRate = results.length > 0 ? ((passed / results.length) * 100).toFixed(2) : "0.00";

  console.log(`Expected tests: ${EXPECTED_SCENARIOS}`);

  console.log(`Total tests: ${results.length}`);

  console.log(`Passed: ${passed}`);

  console.log(`Failed: ${failed}`);

  console.log(`Pass rate: ${passRate}%`);

  if (failed > 0) {
    heading("FAILED TESTS");

    for (const result of results) {
      if (!result.passed) {
        console.log(`${result.id}: ${result.description}`);

        console.log(`  ${result.error}`);
      }
    }
  }

  /*
   * Validate the exact scenario inventory.
   */

  const expectedIds = Array.from(
    { length: EXPECTED_SCENARIOS },
    (_, index) => `SH-${String(index + 1).padStart(3, "0")}`,
  );

  const actualIds = results.map((result) => result.id);

  assert.deepEqual(actualIds, expectedIds, "Shell scenario inventory mismatch.");

  verifyScenarioCounts(results.length, passed, failed, EXPECTED_SCENARIOS);

  /*
   * Successful acceptance must only be emitted
   * after browser cleanup has completed.
   */

  await closeValidationBrowser();

  const suiteResult = {
    suite: SUITE_NAME,
    engine: suiteIdentity.engine,
    version: suiteIdentity.version,
    total: results.length,
    passed,
    failed,
  };

  console.log("");

  console.log(`SUITE_RESULT ${JSON.stringify(suiteResult)}`);

  console.log("FINAL RESULT: PASS");

  process.exitCode = 0;
}

/* ==================================================
   EXECUTION AND FAILURE CLEANUP
================================================== */

main().catch(async (error) => {
  heading("VALIDATION ABORTED");

  console.log(error.stack || error.message);

  console.log(`Tests executed: ${results.length}`);

  try {
    await closeValidationBrowser();
  } catch (cleanupError) {
    console.log("Browser cleanup failed:", cleanupError.message);
  }

  console.log("FINAL RESULT: INCOMPLETE");

  process.exitCode = 1;
});
