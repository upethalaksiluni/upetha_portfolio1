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

const BASE_URL = resolveBaseURL();

const TIMEOUT = 15000;

const EXPECTED_SCENARIOS = 20;

const STORAGE_KEY = "upetha-portfolio-animation";

const CONTROL = ".animation-preference-control";

const STATUS = ".animation-preference-status";

const DOT = ".animation-preference-status-dot";

const RESULTS = [];

let browser = null;

let suiteIdentity = null;

async function openPage(context) {
  const page = await context.newPage();

  const response = await page.goto(BASE_URL, {
    waitUntil: "domcontentloaded",
    timeout: TIMEOUT,
  });

  assert.ok(response, "Navigation returned no response.");

  assert.ok(
    [200, 304].includes(response.status()),
    `Unexpected navigation status: HTTP ${response.status()}`,
  );

  await expect(page.locator(`${CONTROL}[data-hydrated="true"]`)).toBeVisible({
    timeout: TIMEOUT,
  });

  return page;
}

async function expectMotion(page, preference, motion) {
  const root = page.locator("html");

  await expect(root).toHaveAttribute("data-animation-preference", preference);

  await expect(root).toHaveAttribute("data-motion", motion);

  await expect(page.locator(`${CONTROL} [data-preference="${preference}"]`)).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  await expect(page.locator(`${CONTROL} button[aria-pressed="true"]`)).toHaveCount(1);

  const labels = {
    full: "Standard motion enabled",
    reduced: "Reduced motion enabled",
    disabled: "Optional animations disabled",
  };

  assert.ok(Object.hasOwn(labels, motion), `Unsupported resolved motion: ${motion}`);

  await expect(page.locator(STATUS)).toHaveText(labels[motion]);

  await expect(page.locator("#main-content")).toBeVisible();
}

async function selectPreference(page, preference) {
  const button = page.locator(`${CONTROL} [data-preference="${preference}"]`);

  await expect(button).toBeEnabled();

  await button.click();
}

async function expectStoredPreference(page, preference) {
  await expect
    .poll(() => page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY))
    .toBe(preference);
}

async function expectDotColor(page, token) {
  const expectedColor = await page.evaluate((name) => {
    const element = document.createElement("span");

    element.style.color = `var(${name})`;

    document.body.appendChild(element);

    const color = getComputedStyle(element).color;

    element.remove();

    return color;
  }, token);

  await expect(page.locator(DOT)).toHaveCSS("background-color", expectedColor);
}

async function expectNoOverflow(page) {
  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,

    document: document.documentElement.scrollWidth,
  }));

  expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport + 1);
}

async function expectMotionSuppressed(page) {
  const duration = await page.locator(".status-panel").evaluate((element) => {
    const values = getComputedStyle(element).animationDuration.split(",");

    return Math.max(
      ...values.map((value) => {
        const duration = value.trim();

        return duration.endsWith("ms")
          ? Number.parseFloat(duration)
          : Number.parseFloat(duration) * 1000;
      }),
    );
  });

  expect(duration).toBeLessThanOrEqual(1);
}

async function runTest(id, name, callback, contextOptions = {}) {
  const startedAt = Date.now();

  const pageHealthObservers = [];

  const errors = [];

  let context = null;

  console.log(`START ${id}: ${name}`);

  try {
    context = await browser.newContext({
      viewport: {
        width: 1440,
        height: 900,
      },

      reducedMotion: "no-preference",

      ...contextOptions,
    });

    context.setDefaultTimeout(TIMEOUT);

    context.setDefaultNavigationTimeout(TIMEOUT);

    context.on("page", (page) => {
      pageHealthObservers.push(observePageHealth(page));
    });

    await callback(context);
  } catch (error) {
    errors.push(error);
  } finally {
    if (context) {
      try {
        await context.close();
      } catch (error) {
        errors.push(
          new Error(`Browser context cleanup failed: ${error.message}`, {
            cause: error,
          }),
        );
      }
    }
  }

  for (const health of pageHealthObservers) {
    try {
      health.assertHealthy();
    } catch (error) {
      errors.push(error);
    }
  }

  if (pageHealthObservers.length === 0) {
    errors.push(new Error(`${id} did not create an observed browser page.`));
  }

  const passed = errors.length === 0;

  RESULTS.push({
    id,
    name,
    status: passed ? "PASS" : "FAIL",
    durationMs: Date.now() - startedAt,
  });

  if (passed) {
    console.log(`PASS ${id}: ${name} (${Date.now() - startedAt}ms)`);

    return;
  }

  console.error(`FAIL ${id}: ${name}`);

  for (const error of errors) {
    console.error(error.stack || error.message || String(error));
  }
}

async function verifyAccessibility(page, theme) {
  assert.ok(theme === "dark" || theme === "light", `Unsupported accessibility theme: ${theme}`);

  const themeButton = page.locator(".theme-option").filter({
    hasText: new RegExp(`^${theme}$`, "i"),
  });

  await expect(themeButton).toBeEnabled();

  await themeButton.click();

  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);

  const activeBrowser = page.context().browser();

  assert.ok(activeBrowser, "Unable to determine the active browser.");

  const engineName = activeBrowser.browserType().name();

  assert.equal(engineName, suiteIdentity.engine, "Accessibility browser identity mismatch.");

  const scenarioId = theme === "dark" ? "AC-018" : "AC-019";

  const result = runIsolatedAccessibility(engineName, scenarioId);

  expect(result.browser).toBe(engineName);

  expect(result.scenario).toBe(scenarioId);

  expect(result.status).toBe("PASS");

  expect(result.violations).toBe(0);

  expect(result.exitCode).toBe(0);
}

function verifyScenarioInventory() {
  const expectedIds = Array.from(
    {
      length: EXPECTED_SCENARIOS,
    },
    (_, index) => `AC-${String(index + 1).padStart(3, "0")}`,
  );

  const recordedIds = RESULTS.map((result) => result.id);

  assert.deepEqual(recordedIds, expectedIds, "Animation control scenario inventory mismatch.");

  assert.equal(
    new Set(recordedIds).size,
    EXPECTED_SCENARIOS,
    "Duplicate animation control scenarios detected.",
  );

  console.log(`Scenario inventory: ${recordedIds.length}/${EXPECTED_SCENARIOS} PASS`);
}

async function main() {
  console.log("========================================");

  console.log("ANIMATION CONTROL RUNTIME VALIDATION");

  console.log("========================================");

  console.log(`Target: ${BASE_URL}`);

  console.log(`Generated: ${new Date().toISOString()}`);

  console.log("");

  await verifyApplication(BASE_URL);

  browser = await launchValidationBrowser();

  try {
    suiteIdentity = verifyBrowserIdentity(browser);

    console.log(`Verified suite browser: ${suiteIdentity.engine}`);

    console.log(`Verified suite browser version: ${suiteIdentity.version}`);

    // AC-001
    await runTest("AC-001", "Default system motion", async (context) => {
      const page = await openPage(context);

      await expectMotion(page, "system", "full");

      await expectDotColor(page, "--color-success");
    });

    // AC-002
    await runTest(
      "AC-002",
      "System reduced motion",
      async (context) => {
        const page = await openPage(context);

        await expectMotion(page, "system", "reduced");

        await expectDotColor(page, "--color-warning");
      },
      {
        reducedMotion: "reduce",
      },
    );

    // AC-003
    await runTest("AC-003", "Reduced preference selection", async (context) => {
      const page = await openPage(context);

      await selectPreference(page, "reduced");

      await expectMotion(page, "reduced", "reduced");

      await expectStoredPreference(page, "reduced");

      await expectDotColor(page, "--color-warning");
    });

    // AC-004
    await runTest("AC-004", "Disabled preference selection", async (context) => {
      const page = await openPage(context);

      await selectPreference(page, "disabled");

      await expectMotion(page, "disabled", "disabled");

      await expectStoredPreference(page, "disabled");

      await expectDotColor(page, "--color-text-muted");
    });

    // AC-005
    await runTest("AC-005", "Restore system preference", async (context) => {
      const page = await openPage(context);

      await selectPreference(page, "disabled");

      await selectPreference(page, "system");

      await expectMotion(page, "system", "full");

      await expectStoredPreference(page, "system");
    });

    // AC-006
    await runTest("AC-006", "Preference persistence after refresh", async (context) => {
      const page = await openPage(context);

      await selectPreference(page, "reduced");

      await expectStoredPreference(page, "reduced");

      const response = await page.reload({
        waitUntil: "domcontentloaded",
        timeout: TIMEOUT,
      });

      assert.ok(response, "Reload returned no response.");

      assert.ok(
        [200, 304].includes(response.status()),
        `Unexpected reload status: HTTP ${response.status()}`,
      );

      await expect(page.locator(`${CONTROL}[data-hydrated="true"]`)).toBeVisible();

      await expectMotion(page, "reduced", "reduced");
    });

    // AC-007
    await runTest("AC-007", "Dynamic OS motion preference", async (context) => {
      const page = await openPage(context);

      await expectMotion(page, "system", "full");

      await page.emulateMedia({
        reducedMotion: "reduce",
      });

      await expectMotion(page, "system", "reduced");

      await expectDotColor(page, "--color-warning");

      await page.emulateMedia({
        reducedMotion: "no-preference",
      });

      await expectMotion(page, "system", "full");

      await expectDotColor(page, "--color-success");
    });

    // AC-008
    await runTest("AC-008", "Disabled preference overrides OS changes", async (context) => {
      const page = await openPage(context);

      await selectPreference(page, "disabled");

      await page.emulateMedia({
        reducedMotion: "reduce",
      });

      await expectMotion(page, "disabled", "disabled");

      await page.emulateMedia({
        reducedMotion: "no-preference",
      });

      await expectMotion(page, "disabled", "disabled");
    });

    // AC-009
    await runTest("AC-009", "Cross-tab synchronization", async (context) => {
      const first = await openPage(context);

      const second = await openPage(context);

      await selectPreference(first, "reduced");

      await expectMotion(second, "reduced", "reduced");

      await selectPreference(second, "disabled");

      await expectMotion(first, "disabled", "disabled");
    });

    // AC-010
    await runTest("AC-010", "Storage removal fallback", async (context) => {
      const first = await openPage(context);

      const second = await openPage(context);

      await selectPreference(first, "disabled");

      await expectMotion(second, "disabled", "disabled");

      await first.evaluate((key) => {
        localStorage.removeItem(key);
      }, STORAGE_KEY);

      await expectMotion(second, "system", "full");
    });

    // AC-011
    await runTest("AC-011", "Unrelated storage events are ignored", async (context) => {
      const first = await openPage(context);

      const second = await openPage(context);

      await selectPreference(first, "reduced");

      await expectMotion(second, "reduced", "reduced");

      await second.evaluate(() => {
        window.__unrelatedStorageObserved = false;

        window.addEventListener("storage", (event) => {
          if (event.key === "portfolio-unrelated-test") {
            window.__unrelatedStorageObserved = true;
          }
        });
      });

      await first.evaluate(() => {
        localStorage.setItem("portfolio-unrelated-test", "disabled");
      });

      await expect.poll(() => second.evaluate(() => window.__unrelatedStorageObserved)).toBe(true);

      await expectMotion(second, "reduced", "reduced");
    });

    // AC-012
    await runTest(
      "AC-012",
      "Invalid stored preference fallback",
      async (context) => {
        const page = await openPage(context);

        await expectMotion(page, "system", "full");

        await expectStoredPreference(page, "invalid-preference");
      },
      {
        storageState: {
          cookies: [],

          origins: [
            {
              origin: BASE_URL,

              localStorage: [
                {
                  name: STORAGE_KEY,

                  value: "invalid-preference",
                },
              ],
            },
          ],
        },
      },
    );

    // AC-013
    await runTest("AC-013", "Keyboard interaction", async (context) => {
      const page = await openPage(context);

      const reduced = page.locator(`${CONTROL} [data-preference="reduced"]`);

      await reduced.focus();

      await expect(reduced).toBeFocused();

      await page.keyboard.press("Enter");

      await expectMotion(page, "reduced", "reduced");

      const disabled = page.locator(`${CONTROL} [data-preference="disabled"]`);

      await disabled.focus();

      await expect(disabled).toBeFocused();

      await page.keyboard.press("Space");

      await expectMotion(page, "disabled", "disabled");
    });

    // AC-014
    await runTest("AC-014", "Reduced CSS motion policy", async (context) => {
      const page = await openPage(context);

      await selectPreference(page, "reduced");

      await expectMotion(page, "reduced", "reduced");

      await expectMotionSuppressed(page);
    });

    // AC-015
    await runTest("AC-015", "Disabled CSS motion policy", async (context) => {
      const page = await openPage(context);

      await selectPreference(page, "disabled");

      await expectMotion(page, "disabled", "disabled");

      await expectMotionSuppressed(page);
    });

    // AC-016
    await runTest(
      "AC-016",
      "Mobile 320px layout",
      async (context) => {
        const page = await openPage(context);

        await expectNoOverflow(page);

        await selectPreference(page, "reduced");

        await expectMotion(page, "reduced", "reduced");

        await expectNoOverflow(page);

        const buttons = page.locator(`${CONTROL} button`);

        await expect(buttons).toHaveCount(3);

        for (const button of await buttons.all()) {
          const bounds = await button.boundingBox();

          expect(bounds).not.toBeNull();

          expect(bounds.height).toBeGreaterThanOrEqual(44);

          expect(bounds.width).toBeGreaterThanOrEqual(44);
        }
      },
      {
        viewport: {
          width: 320,

          height: 568,
        },
      },
    );

    // AC-017
    await runTest("AC-017", "Responsive viewport coverage", async (context) => {
      const page = await openPage(context);

      const widths = [320, 375, 390, 430, 768, 1023, 1024, 1280, 1366, 1440, 1920];

      for (const width of widths) {
        await page.setViewportSize({
          width,

          height: 900,
        });

        await expectNoOverflow(page);

        await expect(page.locator(CONTROL)).toBeVisible();

        console.log(`  Viewport ${width}px: PASS`);
      }
    });

    // AC-018
    await runTest("AC-018", "Dark theme accessibility", async (context) => {
      const page = await openPage(context);

      await verifyAccessibility(page, "dark");
    });

    // AC-019
    await runTest("AC-019", "Light theme accessibility", async (context) => {
      const page = await openPage(context);

      await verifyAccessibility(page, "light");
    });

    // AC-020
    await runTest("AC-020", "Repeated preference changes", async (context) => {
      const page = await openPage(context);

      const scenarios = [
        ["reduced", "reduced"],

        ["disabled", "disabled"],

        ["system", "full"],

        ["disabled", "disabled"],

        ["reduced", "reduced"],

        ["system", "full"],
      ];

      for (const [preference, motion] of scenarios) {
        await selectPreference(page, preference);

        await expectMotion(page, preference, motion);

        await expectStoredPreference(page, preference);
      }
    });
  } finally {
    if (browser) {
      await browser.close();

      browser = null;

      console.log("Browser cleanup: PASS");
    }
  }

  const total = RESULTS.length;

  const passed = RESULTS.filter((result) => result.status === "PASS").length;

  const failed = RESULTS.filter((result) => result.status === "FAIL").length;

  console.log("");

  console.log("========================================");

  console.log("ANIMATION CONTROL VALIDATION SUMMARY");

  console.log("========================================");

  console.log(`Browser: ${suiteIdentity.engine}`);

  console.log(`Browser version: ${suiteIdentity.version}`);

  console.log(`Expected scenarios: ${EXPECTED_SCENARIOS}`);

  console.log(`Total: ${total}`);

  console.log(`Passed: ${passed}`);

  console.log(`Failed: ${failed}`);

  if (failed > 0) {
    console.log("");

    console.log("Failed scenarios:");

    for (const result of RESULTS.filter((item) => item.status === "FAIL")) {
      console.log(`${result.id}: ${result.name}`);
    }
  }

  verifyScenarioInventory();

  verifyScenarioCounts(total, passed, failed, EXPECTED_SCENARIOS);

  const suiteResult = {
    suite: "CONTROLS",

    engine: suiteIdentity.engine,

    version: suiteIdentity.version,

    total,

    passed,

    failed,
  };

  console.log(`SUITE_RESULT ${JSON.stringify(suiteResult)}`);

  console.log("FINAL RESULT: PASS");

  process.exitCode = 0;
}

main().catch((error) => {
  console.error("");

  console.error("ANIMATION CONTROL VALIDATION ERROR");

  console.error(error.stack || error.message || String(error));

  console.error("FINAL RESULT: NOT ACCEPTED");

  process.exitCode = 1;
});
