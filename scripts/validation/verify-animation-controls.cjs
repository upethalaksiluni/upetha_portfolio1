const { chromium, expect } = require("@playwright/test");
const { runIsolatedAccessibility } = require("./accessibility-runner.cjs");

const BASE_URL = process.env.PORTFOLIO_TEST_URL || "http://localhost:3000";

const STORAGE_KEY = "upetha-portfolio-animation";

const CONTROL = ".animation-preference-control";

const STATUS = ".animation-preference-status";

const DOT = ".animation-preference-status-dot";

const RESULTS = [];

let browser;

async function openPage(context) {
  const page = await context.newPage();

  await page.goto(BASE_URL, {
    waitUntil: "domcontentloaded",
  });

  await expect(page.locator(`${CONTROL}[data-hydrated="true"]`)).toBeVisible();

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
  const context = await browser.newContext({
    viewport: {
      width: 1440,
      height: 900,
    },

    reducedMotion: "no-preference",

    ...contextOptions,
  });

  const runtimeErrors = [];

  context.on("page", (page) => {
    page.on("pageerror", (error) => {
      runtimeErrors.push(error.message);
    });
  });

  const started = Date.now();

  try {
    await callback(context);

    expect(runtimeErrors).toEqual([]);

    RESULTS.push({
      id,
      name,
      status: "PASS",
    });

    console.log(`PASS ${id}: ${name} (${Date.now() - started}ms)`);
  } catch (error) {
    RESULTS.push({
      id,
      name,
      status: "FAIL",
    });

    console.error(`FAIL ${id}: ${name}`);

    console.error(error.stack || error.message);

    if (runtimeErrors.length > 0) {
      console.error("Runtime errors:", runtimeErrors);
    }
  } finally {
    await context.close();
  }
}

async function verifyAccessibility(page, theme) {
  if (theme !== "dark" && theme !== "light") {
    throw new Error(`Unsupported accessibility theme: ${theme}`);
  }

  const themeButton = page.locator(".theme-option").filter({
    hasText: new RegExp(`^${theme}$`, "i"),
  });

  await expect(themeButton).toBeEnabled();

  await themeButton.click();

  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);

  const engineName = page.context().browser()?.browserType().name();

  if (!engineName) {
    throw new Error("Unable to determine the actual browser engine.");
  }

  const scenarioId = theme === "dark" ? "AC-018" : "AC-019";

  const result = runIsolatedAccessibility(engineName, scenarioId);

  expect(result.browser).toBe(engineName);
  expect(result.scenario).toBe(scenarioId);
  expect(result.status).toBe("PASS");
  expect(result.violations).toBe(0);
  expect(result.exitCode).toBe(0);
}

async function main() {
  browser = await chromium.launch({
    headless: true,
  });

  console.log("ANIMATION CONTROL RUNTIME VALIDATION");
  console.log(`Target: ${BASE_URL}`);
  console.log(`Generated: ${new Date().toISOString()}`);
  console.log("");

  try {
    await runTest("AC-001", "Default system motion", async (context) => {
      const page = await openPage(context);

      await expectMotion(page, "system", "full");

      await expectDotColor(page, "--color-success");
    });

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

    await runTest("AC-003", "Reduced preference selection", async (context) => {
      const page = await openPage(context);

      await selectPreference(page, "reduced");

      await expectMotion(page, "reduced", "reduced");

      await expectStoredPreference(page, "reduced");

      await expectDotColor(page, "--color-warning");
    });

    await runTest("AC-004", "Disabled preference selection", async (context) => {
      const page = await openPage(context);

      await selectPreference(page, "disabled");

      await expectMotion(page, "disabled", "disabled");

      await expectStoredPreference(page, "disabled");

      await expectDotColor(page, "--color-text-muted");
    });

    await runTest("AC-005", "Restore system preference", async (context) => {
      const page = await openPage(context);

      await selectPreference(page, "disabled");

      await selectPreference(page, "system");

      await expectMotion(page, "system", "full");

      await expectStoredPreference(page, "system");
    });

    await runTest("AC-006", "Preference persistence after refresh", async (context) => {
      const page = await openPage(context);

      await selectPreference(page, "reduced");

      await expectStoredPreference(page, "reduced");

      await page.reload({
        waitUntil: "domcontentloaded",
      });

      await expect(page.locator(`${CONTROL}[data-hydrated="true"]`)).toBeVisible();

      await expectMotion(page, "reduced", "reduced");
    });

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

    await runTest("AC-009", "Cross-tab synchronization", async (context) => {
      const first = await openPage(context);

      const second = await openPage(context);

      await selectPreference(first, "reduced");

      await expectMotion(second, "reduced", "reduced");

      await selectPreference(second, "disabled");

      await expectMotion(first, "disabled", "disabled");
    });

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

    await runTest("AC-013", "Keyboard interaction", async (context) => {
      const page = await openPage(context);

      const reduced = page.locator(`${CONTROL} [data-preference="reduced"]`);

      await reduced.focus();

      await expect(reduced).toBeFocused();

      await page.keyboard.press("Enter");

      await expectMotion(page, "reduced", "reduced");

      const disabled = page.locator(`${CONTROL} [data-preference="disabled"]`);

      await disabled.focus();

      await page.keyboard.press("Space");

      await expectMotion(page, "disabled", "disabled");
    });

    await runTest("AC-014", "Reduced CSS motion policy", async (context) => {
      const page = await openPage(context);

      await selectPreference(page, "reduced");

      await expectMotion(page, "reduced", "reduced");

      await expectMotionSuppressed(page);
    });

    await runTest("AC-015", "Disabled CSS motion policy", async (context) => {
      const page = await openPage(context);

      await selectPreference(page, "disabled");

      await expectMotion(page, "disabled", "disabled");

      await expectMotionSuppressed(page);
    });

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

    await runTest("AC-018", "Dark theme accessibility", async (context) => {
      const page = await openPage(context);

      await verifyAccessibility(page, "dark");
    });

    await runTest("AC-019", "Light theme accessibility", async (context) => {
      const page = await openPage(context);

      await verifyAccessibility(page, "light");
    });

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
    await browser.close();
  }

  const passed = RESULTS.filter((result) => result.status === "PASS").length;

  const failed = RESULTS.filter((result) => result.status === "FAIL").length;

  console.log("");
  console.log("========================================");
  console.log("ANIMATION CONTROL VALIDATION SUMMARY");
  console.log("========================================");
  console.log(`Total: ${RESULTS.length}`);
  console.log(`Passed: ${passed}`);
  console.log(`Failed: ${failed}`);

  if (failed > 0) {
    console.log("");
    console.log("Failed scenarios:");

    for (const result of RESULTS.filter((item) => item.status === "FAIL")) {
      console.log(`${result.id}: ${result.name}`);
    }
  }

  process.exitCode = failed > 0 ? 1 : 0;
}

main().catch((error) => {
  console.error(error);

  process.exitCode = 1;
});
