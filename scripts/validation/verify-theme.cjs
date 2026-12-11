"use strict";

const assert = require("node:assert/strict");

const {
  resolveBaseURL,
  verifyApplication,
  launchValidationBrowser,
  verifyBrowserIdentity,
  observePageHealth,
  verifyScenarioCounts,
} = require("./browser-runtime.cjs");

/* ==================================================
   VALIDATION CONFIGURATION
================================================== */

const SUITE_ID = "THEME";

const EXPECTED_TEST_COUNT = 14;

const BASE_URL = resolveBaseURL();

const STORAGE_KEY = "upetha-portfolio-theme";

const TIMEOUT = 8000;

const results = [];

const pageHealthRegistry = new WeakMap();

let browser;

let suiteIdentity;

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
   BROWSER CONTEXT
================================================== */

async function createContext(options = {}) {
  assert.ok(browser, "Validation browser is unavailable.");

  const context = await browser.newContext({
    viewport: {
      width: 1440,
      height: 900,
    },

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

function registerPageHealth(page) {
  const existingHealth = pageHealthRegistry.get(page);

  if (existingHealth) {
    return existingHealth;
  }

  const health = observePageHealth(page);

  const consoleErrors = [];

  page.on("console", (message) => {
    if (message.type() === "error") {
      consoleErrors.push(message.text());
    }
  });

  const pageHealth = {
    health,
    consoleErrors,
  };

  pageHealthRegistry.set(page, pageHealth);

  return pageHealth;
}

async function createPage(context) {
  const page = await context.newPage();

  registerPageHealth(page);

  return page;
}

function assertPageHealthy(page, options = {}) {
  const pageHealth = pageHealthRegistry.get(page);

  assert.ok(pageHealth, "Page health monitoring was not registered.");

  pageHealth.health.assertHealthy();

  if (options.checkConsole === true) {
    assert.equal(pageHealth.consoleErrors.length, 0, pageHealth.consoleErrors.join("\n"));
  }
}

function getPageErrors(page) {
  const pageHealth = pageHealthRegistry.get(page);

  if (!pageHealth) {
    return {
      runtimeErrors: [],
      consoleErrors: [],
      crashes: [],
    };
  }

  return {
    runtimeErrors: [...pageHealth.health.runtimeErrors],
    consoleErrors: [...pageHealth.consoleErrors],
    crashes: [...pageHealth.health.crashes],
  };
}

/* ==================================================
   APPLICATION VERIFICATION
================================================== */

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

  await page
    .getByRole("heading", {
      name: "Upetha Laksiluni",
      exact: true,
    })
    .waitFor({
      state: "visible",
    });

  await page.locator(".status-panel").waitFor({
    state: "visible",
  });

  await page
    .getByRole("group", {
      name: "Colour theme preference",
    })
    .getByRole("button", {
      name: /^dark$/i,
    })
    .waitFor({
      state: "visible",
    });
}

/* ==================================================
   THEME ASSERTIONS
================================================== */

async function waitForThemeReady(page) {
  await page.locator('.theme-switcher[data-hydrated="true"]').waitFor({
    state: "visible",
    timeout: TIMEOUT,
  });
}

async function expectTheme(page, expectedPreference, expectedTheme) {
  await waitForThemeReady(page);

  await page.waitForFunction(
    ({ preference, theme }) => {
      const root = document.documentElement;

      return (
        root.getAttribute("data-theme-preference") === preference &&
        root.getAttribute("data-theme") === theme
      );
    },

    {
      preference: expectedPreference,
      theme: expectedTheme,
    },

    {
      timeout: TIMEOUT,
    },
  );

  const activeButton = page
    .getByRole("group", {
      name: "Colour theme preference",
    })
    .getByRole("button", {
      name: new RegExp(`^${expectedPreference}$`, "i"),
    });

  await activeButton.waitFor({
    state: "visible",
  });

  await page.waitForFunction(
    (preference) => {
      const buttons = Array.from(document.querySelectorAll(".theme-option"));

      return buttons.some(
        (button) =>
          button.textContent.trim().toLowerCase() === preference &&
          button.getAttribute("aria-pressed") === "true",
      );
    },

    expectedPreference,

    {
      timeout: TIMEOUT,
    },
  );

  assert.equal(await activeButton.getAttribute("aria-pressed"), "true");
}

async function selectTheme(page, theme) {
  await waitForThemeReady(page);

  await page
    .getByRole("group", {
      name: "Colour theme preference",
    })
    .getByRole("button", {
      name: new RegExp(`^${theme}$`, "i"),
    })
    .click();
}

async function getStoredTheme(page) {
  return page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY);
}

async function expectStoredTheme(page, expectedTheme) {
  await page.waitForFunction(
    ({ key, value }) => localStorage.getItem(key) === value,

    {
      key: STORAGE_KEY,
      value: expectedTheme,
    },

    {
      timeout: TIMEOUT,
    },
  );

  assert.equal(await getStoredTheme(page), expectedTheme);
}

/* ==================================================
   FAILURE DIAGNOSTICS
================================================== */

async function printFailureDiagnostics(page) {
  if (!page) {
    return;
  }

  if (!page.isClosed()) {
    try {
      console.log(
        "      Browser state:",
        JSON.stringify(
          await page.evaluate(() => ({
            preference: document.documentElement.getAttribute("data-theme-preference"),

            theme: document.documentElement.getAttribute("data-theme"),

            buttons: Array.from(
              document.querySelectorAll(".theme-option"),

              (button) => ({
                text: button.textContent.trim(),

                pressed: button.getAttribute("aria-pressed"),
              }),
            ),

            stored: localStorage.getItem("upetha-portfolio-theme"),

            readyState: document.readyState,

            hydrated: document.querySelector(".theme-switcher")?.getAttribute("data-hydrated"),
          })),
        ),
      );
    } catch (diagnosticError) {
      console.log("      Diagnostic unavailable:", diagnosticError.message);
    }
  }

  const errors = getPageErrors(page);

  console.log("      Runtime errors:", JSON.stringify(errors.runtimeErrors));

  console.log("      Console errors:", JSON.stringify(errors.consoleErrors));

  console.log("      Page crashes:", JSON.stringify(errors.crashes));
}

/* ==================================================
   ISOLATED TEST RUNNER
================================================== */

async function runTest(id, description, callback) {
  let context;

  let page;

  let failure = null;

  try {
    context = await createContext();

    page = await createPage(context);

    await openApplication(page);

    await waitForThemeReady(page);

    await callback({
      page,
      context,
    });

    /*
     * All scenarios must be free from JavaScript runtime
     * errors and browser crashes.
     *
     * TH-013 intentionally requests an HTTP 404 page.
     * Console errors caused by that expected response
     * must not be treated as JavaScript runtime errors.
     */

    assertPageHealthy(page, {
      checkConsole: id !== "TH-013",
    });
  } catch (error) {
    failure = error;

    await printFailureDiagnostics(page);
  } finally {
    if (context) {
      try {
        await context.close();
      } catch (cleanupError) {
        console.log("      Context cleanup failed:", cleanupError.message);

        if (!failure) {
          failure = cleanupError;
        }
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

    console.log(`      ${failure.message}`);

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
   ENVIRONMENT PREFLIGHT
================================================== */

async function runPreflight() {
  heading("1. ENVIRONMENT PREFLIGHT");

  await verifyApplication(BASE_URL, TIMEOUT);

  browser = await launchValidationBrowser();

  suiteIdentity = verifyBrowserIdentity(browser);

  console.log(`PASS: ${suiteIdentity.engine} launched successfully.`);

  const preflightContext = await createContext();

  try {
    const preflightPage = await createPage(preflightContext);

    await openApplication(preflightPage);

    await waitForThemeReady(preflightPage);

    assertPageHealthy(preflightPage, {
      checkConsole: true,
    });

    console.log("PASS: Portfolio homepage loaded.");

    console.log("PASS: Theme controls available.");

    console.log("PASS: Preflight page health.");
  } finally {
    await preflightContext.close();
  }
}

/* ==================================================
   THEME TEST CASES
================================================== */

async function runThemeTests() {
  heading("2. THEME BEHAVIOUR TESTS");

  /* ----------------------------------------------
     TH-001
  ---------------------------------------------- */

  await runTest(
    "TH-001",
    "Fresh browser context defaults to dark",

    async ({ page }) => {
      await expectTheme(page, "dark", "dark");
    },
  );

  /* ----------------------------------------------
     TH-002
  ---------------------------------------------- */

  await runTest(
    "TH-002",
    "Light theme selection",

    async ({ page }) => {
      await selectTheme(page, "light");

      await expectTheme(page, "light", "light");

      await expectStoredTheme(page, "light");
    },
  );

  /* ----------------------------------------------
     TH-003
  ---------------------------------------------- */

  await runTest(
    "TH-003",
    "Theme persists after refresh",

    async ({ page }) => {
      await selectTheme(page, "light");

      await expectTheme(page, "light", "light");

      await expectStoredTheme(page, "light");

      await page.reload({
        waitUntil: "domcontentloaded",
      });

      await expectTheme(page, "light", "light");

      await expectStoredTheme(page, "light");
    },
  );

  /* ----------------------------------------------
     TH-004
  ---------------------------------------------- */

  await runTest(
    "TH-004",
    "Dark theme selection",

    async ({ page }) => {
      await selectTheme(page, "light");

      await expectTheme(page, "light", "light");

      await selectTheme(page, "dark");

      await expectTheme(page, "dark", "dark");

      await expectStoredTheme(page, "dark");
    },
  );

  /* ----------------------------------------------
     TH-005
  ---------------------------------------------- */

  await runTest(
    "TH-005",
    "System theme follows dark OS preference",

    async ({ page }) => {
      await page.emulateMedia({
        colorScheme: "dark",
      });

      await selectTheme(page, "system");

      await expectTheme(page, "system", "dark");

      await expectStoredTheme(page, "system");
    },
  );

  /* ----------------------------------------------
     TH-006
  ---------------------------------------------- */

  await runTest(
    "TH-006",
    "System theme responds to OS changes",

    async ({ page }) => {
      await selectTheme(page, "system");

      await expectTheme(page, "system", "dark");

      await page.emulateMedia({
        colorScheme: "light",
      });

      await expectTheme(page, "system", "light");

      await page.emulateMedia({
        colorScheme: "dark",
      });

      await expectTheme(page, "system", "dark");

      await expectStoredTheme(page, "system");
    },
  );

  /* ----------------------------------------------
     TH-007
  ---------------------------------------------- */

  await runTest(
    "TH-007",
    "Theme synchronizes between browser tabs",

    async ({ page, context }) => {
      await selectTheme(page, "system");

      await expectTheme(page, "system", "dark");

      await expectStoredTheme(page, "system");

      const secondPage = await createPage(context);

      try {
        await openApplication(secondPage);

        await expectTheme(secondPage, "system", "dark");

        await selectTheme(page, "light");

        await expectTheme(page, "light", "light");

        await expectTheme(secondPage, "light", "light");

        assertPageHealthy(secondPage, {
          checkConsole: true,
        });
      } finally {
        await secondPage.close();
      }
    },
  );

  /* ----------------------------------------------
     TH-008
  ---------------------------------------------- */

  await runTest(
    "TH-008",
    "Keyboard activation of theme controls",

    async ({ page }) => {
      await selectTheme(page, "light");

      await expectTheme(page, "light", "light");

      const darkButton = page
        .getByRole("group", {
          name: "Colour theme preference",
        })
        .getByRole("button", {
          name: /^dark$/i,
        });

      await darkButton.focus();

      await page.keyboard.press("Enter");

      await expectTheme(page, "dark", "dark");

      const lightButton = page
        .getByRole("group", {
          name: "Colour theme preference",
        })
        .getByRole("button", {
          name: /^light$/i,
        });

      await lightButton.focus();

      await page.keyboard.press("Space");

      await expectTheme(page, "light", "light");
    },
  );

  /* ----------------------------------------------
     TH-009
  ---------------------------------------------- */

  await runTest(
    "TH-009",
    "Mobile viewport has no horizontal overflow",

    async ({ page }) => {
      await page.setViewportSize({
        width: 320,
        height: 720,
      });

      await page.locator(".status-panel").waitFor({
        state: "visible",
      });

      const dimensions = await page.evaluate(() => ({
        viewport: document.documentElement.clientWidth,

        document: document.documentElement.scrollWidth,
      }));

      assert.ok(dimensions.viewport > 0, "Invalid viewport dimensions.");

      assert.ok(
        dimensions.document <= dimensions.viewport + 1,

        `Horizontal overflow detected: ` +
          `${dimensions.document}px / ` +
          `${dimensions.viewport}px`,
      );

      console.log(`      Viewport: ${dimensions.viewport}px`);

      console.log(`      Document: ${dimensions.document}px`);
    },
  );

  /* ----------------------------------------------
     TH-010
  ---------------------------------------------- */

  await runTest(
    "TH-010",
    "Reduced-motion preference is respected",

    async ({ page }) => {
      await page.emulateMedia({
        reducedMotion: "reduce",
      });

      const animationDuration = await page.locator(".status-panel").evaluate((element) => {
        return getComputedStyle(element).animationDuration;
      });

      const durationMs = animationDuration
        .split(",")
        .map((duration) => duration.trim())
        .map((duration) =>
          duration.endsWith("ms")
            ? Number.parseFloat(duration)
            : Number.parseFloat(duration) * 1000,
        );

      assert.ok(
        durationMs.every((duration) => Number.isFinite(duration) && duration <= 1),

        `Unexpected animation duration: ` + animationDuration,
      );
    },
  );

  /* ----------------------------------------------
     TH-011
  ---------------------------------------------- */

  await runTest(
    "TH-011",
    "GitHub profile link remains correct",

    async ({ page }) => {
      const link = page.getByRole("main").getByRole("link", {
        name: "GitHub Profile",
        exact: true,
      });

      assert.equal(await link.getAttribute("href"), "https://github.com/upethalaksiluni");

      assert.equal(await link.getAttribute("target"), "_blank");

      const rel = (await link.getAttribute("rel")) || "";

      assert.ok(rel.includes("noopener"));

      assert.ok(rel.includes("noreferrer"));
    },
  );

  /* ----------------------------------------------
     TH-012
  ---------------------------------------------- */

  await runTest(
    "TH-012",
    "No homepage runtime or console errors",

    async ({ page }) => {
      console.log("      TH-012: Checking expected theme");

      await expectTheme(page, "dark", "dark");

      console.log("      TH-012: Selecting light");

      await selectTheme(page, "light");

      console.log("      TH-012: Checking expected theme");

      await expectTheme(page, "light", "light");

      console.log("      TH-012: Selecting dark");

      await selectTheme(page, "dark");

      console.log("      TH-012: Checking expected theme");

      await expectTheme(page, "dark", "dark");

      assertPageHealthy(page, {
        checkConsole: true,
      });
    },
  );

  /* ----------------------------------------------
     TH-013
  ---------------------------------------------- */

  await runTest(
    "TH-013",
    "Custom 404 preserves selected theme",

    async ({ page }) => {
      await selectTheme(page, "light");

      await expectTheme(page, "light", "light");

      await expectStoredTheme(page, "light");

      /*
       * Verify the homepage is healthy before the
       * intentional navigation to a missing route.
       */

      assertPageHealthy(page, {
        checkConsole: true,
      });

      const response = await page.goto(
        new URL("/theme-validation-not-found", BASE_URL).href,

        {
          waitUntil: "domcontentloaded",
        },
      );

      assert.equal(response?.status(), 404);

      await page
        .getByRole("heading", {
          name: /page not found/i,
        })
        .waitFor({
          state: "visible",
        });

      await page.waitForFunction(
        () => {
          const root = document.documentElement;

          return (
            root.getAttribute("data-theme") === "light" &&
            root.getAttribute("data-theme-preference") === "light"
          );
        },

        undefined,

        {
          timeout: TIMEOUT,
        },
      );

      /*
       * The expected HTTP 404 may produce a browser
       * console error. JavaScript runtime errors and
       * browser crashes must still fail this scenario.
       */

      assertPageHealthy(page);

      console.log("      Expected HTTP 404 response verified.");
    },
  );

  /* ----------------------------------------------
     TH-014
  ---------------------------------------------- */

  await runTest(
    "TH-014",
    "Saved preference restored in a new context",

    async ({ page, context }) => {
      await selectTheme(page, "light");

      await expectTheme(page, "light", "light");

      await expectStoredTheme(page, "light");

      const savedState = await context.storageState();

      const restoredContext = await createContext({
        storageState: savedState,

        colorScheme: "dark",
      });

      try {
        const restoredPage = await createPage(restoredContext);

        await openApplication(restoredPage);

        await expectTheme(restoredPage, "light", "light");

        assertPageHealthy(restoredPage, {
          checkConsole: true,
        });
      } finally {
        await restoredContext.close();
      }
    },
  );
}

/* ==================================================
   FINAL RESULT VALIDATION
================================================== */

function summarizeResults() {
  heading("3. FINAL THEME VALIDATION SUMMARY");

  const total = results.length;

  const passed = results.filter((result) => result.passed).length;

  const failed = total - passed;

  console.log(`Expected tests: ${EXPECTED_TEST_COUNT}`);

  console.log(`Total tests: ${total}`);

  console.log(`Passed: ${passed}`);

  console.log(`Failed: ${failed}`);

  if (failed > 0) {
    console.log("");

    console.log("FAILED TESTS");

    for (const result of results) {
      if (!result.passed) {
        console.log(`${result.id}: ${result.description}`);

        console.log(`  ${result.error}`);
      }
    }
  }

  /*
   * Verify that every expected scenario was executed
   * exactly once and in the expected sequence.
   */

  const expectedIds = Array.from(
    {
      length: EXPECTED_TEST_COUNT,
    },

    (_, index) => `TH-${String(index + 1).padStart(3, "0")}`,
  );

  const executedIds = results.map((result) => result.id);

  assert.deepEqual(executedIds, expectedIds, "Theme scenario inventory mismatch.");

  verifyScenarioCounts(total, passed, failed, EXPECTED_TEST_COUNT);

  assert.ok(suiteIdentity, "Actual browser identity was not recorded.");

  return {
    suite: SUITE_ID,

    engine: suiteIdentity.engine,

    version: suiteIdentity.version,

    total,

    passed,

    failed,
  };
}

/* ==================================================
   MAIN VALIDATION
================================================== */

async function main() {
  heading("PORTFOLIO THEME BROWSER VALIDATION");

  console.log(`Generated: ${new Date().toISOString()}`);

  console.log(`Target: ${BASE_URL}`);

  console.log(`Operation timeout: ${TIMEOUT}ms`);

  console.log(`Suite: ${SUITE_ID}`);

  console.log(`Expected scenarios: ${EXPECTED_TEST_COUNT}`);

  await runPreflight();

  await runThemeTests();

  return summarizeResults();
}

/* ==================================================
   EXECUTION AND CLEANUP
================================================== */

async function execute() {
  let suiteResult = null;

  let failure = null;

  try {
    suiteResult = await main();
  } catch (error) {
    failure = error;
  } finally {
    if (browser) {
      try {
        await browser.close();

        console.log("PASS: Validation browser closed.");
      } catch (cleanupError) {
        console.error("Browser cleanup failed:", cleanupError.message);

        if (!failure) {
          failure = cleanupError;
        }
      }
    }
  }

  if (failure) {
    heading("VALIDATION NOT ACCEPTED");

    console.error(failure.message);

    console.log(`Tests executed: ${results.length}`);

    console.log("FINAL RESULT: FAIL");

    process.exitCode = 1;

    return;
  }

  assert.ok(suiteResult, "Structured suite result was not generated.");

  console.log("");

  console.log(`SUITE_RESULT ${JSON.stringify(suiteResult)}`);

  console.log("FINAL RESULT: PASS");

  process.exitCode = 0;
}

execute().catch((error) => {
  console.error("Unexpected validation failure:", error);

  process.exitCode = 1;
});
