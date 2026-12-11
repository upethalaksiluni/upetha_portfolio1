"use strict";

const assert = require("node:assert/strict");
const { chromium } = require("@playwright/test");

/* ==================================================
   VALIDATION CONFIGURATION
================================================== */

const BASE_URL = process.env.PORTFOLIO_TEST_URL || "http://localhost:3000";

const STORAGE_KEY = "upetha-portfolio-theme";

const TIMEOUT = 8000;

const results = [];

let browser;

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
   SERVER AVAILABILITY PREFLIGHT
================================================== */

async function verifyServerAvailability() {
  console.log(`Checking application: ${BASE_URL}`);

  let response;

  try {
    response = await fetch(BASE_URL, {
      signal: AbortSignal.timeout(TIMEOUT),
      cache: "no-store",
    });
  } catch (error) {
    throw new Error(
      "Development server is unavailable.\n" +
        `Target: ${BASE_URL}\n` +
        `Reason: ${error.message}\n` +
        "Start npm.cmd run dev in a separate terminal.",
    );
  }

  if (!response.ok) {
    throw new Error(`Application returned HTTP ${response.status}.`);
  }

  const html = await response.text();

  assert.ok(html.includes("Upetha Laksiluni"), "The expected portfolio application was not found.");

  console.log(`PASS: Application available | HTTP ${response.status}`);
}

/* ==================================================
   BROWSER CONTEXT
================================================== */

async function createContext(options = {}) {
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
   ISOLATED TEST RUNNER
================================================== */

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
    await waitForThemeReady(page);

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
    if (page && !page.isClosed()) {
      try {
        console.log(
          "      Browser state:",
          JSON.stringify(
            await page.evaluate(() => ({
              preference: document.documentElement.getAttribute("data-theme-preference"),
              theme: document.documentElement.getAttribute("data-theme"),
              buttons: Array.from(document.querySelectorAll(".theme-option"), (button) => ({
                text: button.textContent.trim(),
                pressed: button.getAttribute("aria-pressed"),
              })),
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
    console.log("      Runtime errors:", JSON.stringify(runtimeErrors));
    results.push({
      id,
      description,
      passed: false,
      error: error.message,
    });

    console.log(`FAIL: ${id} | ${description}`);

    console.log(`      ${error.message}`);
  } finally {
    if (context) {
      await context.close();
    }
  }
}

/* ==================================================
   MAIN VALIDATION
================================================== */

async function main() {
  heading("PORTFOLIO THEME BROWSER VALIDATION");

  console.log(`Generated: ${new Date().toISOString()}`);

  console.log(`Target: ${BASE_URL}`);

  console.log(`Operation timeout: ${TIMEOUT}ms`);

  /* ----------------------------------------------
     PRE-FLIGHT CHECKS
  ---------------------------------------------- */

  heading("1. ENVIRONMENT PREFLIGHT");

  await verifyServerAvailability();

  browser = await chromium.launch({
    headless: true,
  });

  console.log("PASS: Chromium launched successfully.");

  const preflightContext = await createContext();

  try {
    const preflightPage = await preflightContext.newPage();

    await openApplication(preflightPage);
    await waitForThemeReady(preflightPage);

    console.log("PASS: Portfolio homepage loaded.");

    console.log("PASS: Theme controls available.");
  } finally {
    await preflightContext.close();
  }

  /* ----------------------------------------------
     THEME TEST CASES
  ---------------------------------------------- */

  heading("2. THEME BEHAVIOUR TESTS");

  await runTest(
    "TH-001",
    "Fresh browser context defaults to dark",

    async ({ page }) => {
      await expectTheme(page, "dark", "dark");
    },
  );

  await runTest(
    "TH-002",
    "Light theme selection",

    async ({ page }) => {
      await selectTheme(page, "light");

      await expectTheme(page, "light", "light");

      await expectStoredTheme(page, "light");
    },
  );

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

  await runTest(
    "TH-007",
    "Theme synchronizes between browser tabs",

    async ({ page, context }) => {
      await selectTheme(page, "system");

      await expectTheme(page, "system", "dark");

      await expectStoredTheme(page, "system");

      const secondPage = await context.newPage();

      try {
        await openApplication(secondPage);

        await expectTheme(secondPage, "system", "dark");

        await selectTheme(page, "light");

        await expectTheme(page, "light", "light");

        await expectTheme(secondPage, "light", "light");
      } finally {
        await secondPage.close();
      }
    },
  );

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

  await runTest(
    "TH-012",
    "No homepage runtime or console errors",

    async ({ page, runtimeErrors }) => {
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

      assert.equal(
        runtimeErrors.length,
        0,

        runtimeErrors.join("\n"),
      );
    },
  );

  await runTest(
    "TH-013",
    "Custom 404 preserves selected theme",

    async ({ page }) => {
      await selectTheme(page, "light");

      await expectTheme(page, "light", "light");

      await expectStoredTheme(page, "light");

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
    },
  );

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
        const restoredPage = await restoredContext.newPage();

        await openApplication(restoredPage);

        await expectTheme(restoredPage, "light", "light");
      } finally {
        await restoredContext.close();
      }
    },
  );

  /* ----------------------------------------------
     FINAL RESULTS
  ---------------------------------------------- */

  heading("3. FINAL THEME VALIDATION SUMMARY");

  const passed = results.filter((result) => result.passed).length;

  const failed = results.length - passed;

  console.log(`Total tests: ${results.length}`);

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

  const successful = results.length === 14 && failed === 0;

  console.log("");

  console.log(`FINAL RESULT: ${successful ? "PASS" : "FAIL"}`);

  process.exitCode = successful ? 0 : 1;
}

/* ==================================================
   EXECUTION AND CLEANUP
================================================== */

main()
  .catch((error) => {
    heading("VALIDATION ABORTED");

    console.log(error.message);

    console.log("");

    console.log(`Tests executed: ${results.length}`);

    console.log("FINAL RESULT: INCOMPLETE");

    process.exitCode = 1;
  })
  .finally(async () => {
    if (browser) {
      await browser.close();
    }
  });
