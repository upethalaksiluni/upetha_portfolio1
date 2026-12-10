"use strict";

const assert = require("node:assert/strict");
const { chromium, expect } = require("@playwright/test");
const { AxeBuilder } = require("@axe-core/playwright");

const BASE_URL = process.env.PORTFOLIO_TEST_URL || "http://localhost:3000";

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

expect.configure({
  timeout: TIMEOUT,
});

function heading(title) {
  console.log("");
  console.log("========================================");
  console.log(title);
  console.log("========================================");
}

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

async function waitForHydration(page) {
  await expect(page.locator('.theme-switcher[data-hydrated="true"]')).toBeVisible({
    timeout: TIMEOUT,
  });
}

async function openApplication(page) {
  const response = await page.goto(BASE_URL, {
    waitUntil: "domcontentloaded",
  });

  assert.equal(response?.status(), 200, "Homepage did not return HTTP 200.");

  await waitForHydration(page);
}

async function createContext(options = {}) {
  const context = await browser.newContext({
    viewport: DESKTOP_VIEWPORT,
    colorScheme: "dark",
    ...options,
  });

  context.setDefaultTimeout(TIMEOUT);

  context.setDefaultNavigationTimeout(TIMEOUT);

  return context;
}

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

async function selectTheme(page, theme) {
  await page
    .getByRole("button", {
      name: theme,
      exact: true,
    })
    .click();

  await expect(page.locator("html")).toHaveAttribute("data-theme", theme.toLowerCase());
}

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

  assert.ok(
    dimensions.document <= dimensions.viewport + 1,

    `Horizontal overflow: ${dimensions.document}px / ${dimensions.viewport}px`,
  );

  return dimensions;
}

async function runAccessibilityAudit(page) {
  const audit = await new AxeBuilder({
    page,
  })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();

  if (audit.violations.length > 0) {
    for (const violation of audit.violations) {
      console.log(`      AXE: ${violation.id}`);

      console.log(`      Impact: ${violation.impact}`);

      console.log(`      Description: ${violation.description}`);

      for (const node of violation.nodes) {
        console.log(`      Target: ${JSON.stringify(node.target)}`);

        console.log(`      HTML: ${node.html}`);

        console.log(`      Failure: ${node.failureSummary}`);
      }
    }
  }

  assert.equal(
    audit.violations.length,
    0,
    `${audit.violations.length} accessibility violation(s) detected.`,
  );

  console.log(`      Axe rules passed: ${audit.passes.length}`);

  console.log(`      Manual review candidates: ${audit.incomplete.length}`);
}

async function runTest(id, description, callback) {
  let context;
  let page;

  const runtimeErrors = [];

  try {
    context = await createContext();

    page = await context.newPage();

    page.on("pageerror", (error) => {
      runtimeErrors.push(error.message);
    });

    page.on("console", (message) => {
      if (message.type() === "error") {
        runtimeErrors.push(message.text());
      }
    });

    await openApplication(page);

    await callback({
      page,
      context,
      runtimeErrors,
    });

    results.push({
      id,
      description,
      passed: true,
    });

    console.log(`PASS: ${id} | ${description}`);
  } catch (error) {
    results.push({
      id,
      description,
      passed: false,
      error: error.message,
    });

    console.log(`FAIL: ${id} | ${description}`);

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

    console.log("      Runtime errors:", JSON.stringify(runtimeErrors));
  } finally {
    if (context) {
      await context.close();
    }
  }
}

async function main() {
  heading("PORTFOLIO APPLICATION SHELL VALIDATION");

  console.log(`Generated: ${new Date().toISOString()}`);

  console.log(`Target: ${BASE_URL}`);

  console.log(`Operation timeout: ${TIMEOUT}ms`);

  heading("1. ENVIRONMENT PREFLIGHT");

  const response = await fetch(BASE_URL, {
    signal: AbortSignal.timeout(TIMEOUT),
  });

  assert.equal(response.status, 200, "Application unavailable.");

  browser = await chromium.launch({
    headless: true,
  });

  console.log("PASS: Application available.");

  console.log("PASS: Chromium launched.");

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

    await runAccessibilityAudit(page);
  });

  await runTest("SH-026", "Dark theme accessibility", async ({ page }) => {
    await selectTheme(page, "Dark");

    await runAccessibilityAudit(page);
  });

  await runTest("SH-027", "Mobile drawer accessibility", async ({ page }) => {
    await openMobileDrawer(page);

    await runAccessibilityAudit(page);
  });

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
  });

  heading("7. FINAL SHELL VALIDATION SUMMARY");

  const passed = results.filter((result) => result.passed).length;

  const failed = results.length - passed;

  console.log(`Total tests: ${results.length}`);

  console.log(`Passed: ${passed}`);

  console.log(`Failed: ${failed}`);

  console.log(`Pass rate: ${((passed / results.length) * 100).toFixed(2)}%`);

  if (failed > 0) {
    heading("FAILED TESTS");

    for (const result of results) {
      if (!result.passed) {
        console.log(`${result.id}: ${result.description}`);

        console.log(`  ${result.error}`);
      }
    }
  }

  const successful = results.length === 30 && failed === 0;

  console.log("");

  console.log(`FINAL RESULT: ${successful ? "PASS" : "FAIL"}`);

  process.exitCode = successful ? 0 : 1;
}

main()
  .catch((error) => {
    heading("VALIDATION ABORTED");

    console.log(error.stack);

    console.log(`Tests executed: ${results.length}`);

    console.log("FINAL RESULT: INCOMPLETE");

    process.exitCode = 1;
  })
  .finally(async () => {
    if (browser) {
      await browser.close();
    }
  });
