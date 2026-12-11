"use strict";

const assert = require("node:assert/strict");
const { expect } = require("@playwright/test");

const {
  resolveBrowserName,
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

const SCENARIO_ID = "VA-013";

const TIMEOUT = 10000;
const STEP_TIMEOUT = 15000;
const TOTAL_TIMEOUT = 120000;

const VIEWPORT = Object.freeze({
  width: 390,
  height: 844,
});

const CARD_SELECTOR = "[data-animation-preview-card]";
const REVEAL_SELECTOR = ".viewport-reveal";

const EXPECTED_CARD_IDS = Object.freeze([
  "viewport-reveal",
  "stagger-sequence",
  "accessible-motion",
  "performance",
  "reusable-components",
  "progressive-enhancement",
]);

const EXPECTED_REVEAL_COUNT = 9;

/* ==================================================
   EXECUTION STATE
================================================== */

let engineName = null;
let baseURL = null;

let browser = null;
let context = null;
let page = null;

let browserIdentity = null;
let pageHealth = null;

let activeStep = "Initialization";

let validationPassed = false;
let cleanupPassed = false;

const completedSteps = [];
const failures = [];

const diagnostics = {
  javaScriptDisabled: false,
  cardCount: 0,
  visibleCards: 0,
  cardsReached: 0,
  revealCount: 0,
  visibleReveals: 0,
  viewportWidth: 0,
  documentWidth: 0,
};

/* ==================================================
   LOGGING
================================================== */

function heading(title) {
  console.log("");
  console.log("========================================");
  console.log(title);
  console.log("========================================");
}

function recordFailure(step, error) {
  const message = error?.message || String(error);

  failures.push({
    step,
    message,
  });

  console.error(`FAILED STEP: ${step}`);
  console.error(error?.stack || message);
}

/* ==================================================
   ARGUMENT VALIDATION
================================================== */

function validateArguments() {
  assert.ok(process.argv.length <= 3, "Unexpected progressive enhancement validator arguments.");

  engineName = resolveBrowserName(process.argv[2] || process.env.PORTFOLIO_TEST_BROWSER);

  baseURL = resolveBaseURL();

  process.env.PORTFOLIO_TEST_BROWSER = engineName;
  process.env.PORTFOLIO_TEST_URL = baseURL;
}

/* ==================================================
   TIMEOUT MANAGEMENT
================================================== */

async function withTimeout(operation, timeout, label) {
  let timer;

  try {
    return await Promise.race([
      Promise.resolve().then(operation),

      new Promise((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error(`${label} exceeded ${timeout}ms.`));
        }, timeout);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

async function runStep(label, operation, timeout = STEP_TIMEOUT) {
  activeStep = label;

  assert.ok(!completedSteps.includes(label), `Duplicate validation step: ${label}`);

  const startedAt = Date.now();

  console.log(`START: ${label}`);

  const result = await withTimeout(operation, timeout, label);

  completedSteps.push(label);

  console.log(`PASS: ${label} (${Date.now() - startedAt}ms)`);

  return result;
}

/* ==================================================
   APPLICATION PREFLIGHT
================================================== */

async function verifyServer() {
  const result = await verifyApplication(baseURL, TIMEOUT);

  assert.equal(result.baseURL, baseURL);
  assert.equal(result.status, 200);

  console.log(`Application response: HTTP ${result.status}`);
}

/* ==================================================
   PAGE HEALTH MONITORING
================================================== */

function attachPageHealthMonitoring() {
  assert.ok(page, "Browser page is unavailable.");

  pageHealth = observePageHealth(page);

  page.on("crash", () => {
    console.error(`PAGE CRASH during: ${activeStep}`);
  });

  page.on("pageerror", (error) => {
    console.error(`PAGE ERROR: ${error.message}`);
  });
}

function assertPageHealthy() {
  assert.ok(pageHealth, "Page health monitoring was not initialized.");

  pageHealth.assertHealthy();
}

/* ==================================================
   JAVASCRIPT-DISABLED BEHAVIOUR
================================================== */

async function verifyJavaScriptDisabled() {
  /*
   * Playwright evaluation runs through its automation
   * protocol. It does not establish that ordinary page
   * scripts are enabled.
   *
   * A separate probe page verifies that an inline
   * document script cannot execute.
   */

  const probePage = await context.newPage();

  const probeHealth = observePageHealth(probePage);

  try {
    await probePage.setContent(
      `<!DOCTYPE html>
      <html lang="en">
        <head>
          <title>JavaScript disabled probe</title>
        </head>
        <body>
          <p id="probe">not-executed</p>
          <script>
            document.getElementById("probe").textContent =
              "executed";
          </script>
        </body>
      </html>`,
      {
        waitUntil: "load",
        timeout: TIMEOUT,
      },
    );

    await expect(probePage.locator("#probe")).toHaveText("not-executed", {
      timeout: TIMEOUT,
    });

    probeHealth.assertHealthy();
  } finally {
    await probePage.close();
  }

  probeHealth.assertHealthy();

  diagnostics.javaScriptDisabled = true;

  console.log("JavaScript execution probe: DISABLED");
}

/* ==================================================
   PORTFOLIO NAVIGATION
================================================== */

async function navigateToPortfolio() {
  const response = await page.goto(baseURL, {
    waitUntil: "domcontentloaded",
    timeout: TIMEOUT,
  });

  assert.ok(response, "Navigation returned no response.");

  expect(response.status()).toBe(200);

  expect(new URL(page.url()).origin).toBe(baseURL);

  assertPageHealthy();
}

/* ==================================================
   ESSENTIAL PORTFOLIO CONTENT
================================================== */

async function verifyPrimaryHeading() {
  await expect(
    page.getByRole("heading", {
      name: "Upetha Laksiluni",
      exact: true,
    }),
  ).toBeVisible({
    timeout: TIMEOUT,
  });
}

async function verifyFrameworkHeading() {
  await expect(
    page.getByRole("heading", {
      name: "Global Animation Framework",
      exact: true,
    }),
  ).toBeVisible({
    timeout: TIMEOUT,
  });
}

/* ==================================================
   PREVIEW CARD INVENTORY
================================================== */

async function verifyCardInventory() {
  const cards = page.locator(CARD_SELECTOR);

  await expect(cards).toHaveCount(EXPECTED_CARD_IDS.length, {
    timeout: TIMEOUT,
  });

  const actualIds = await cards.evaluateAll((elements) =>
    elements.map((element) => element.getAttribute("data-animation-preview-card")),
  );

  assert.deepEqual(actualIds, EXPECTED_CARD_IDS, "Animation preview card inventory mismatch.");

  assert.equal(
    new Set(actualIds).size,
    EXPECTED_CARD_IDS.length,
    "Duplicate animation preview card IDs detected.",
  );

  diagnostics.cardCount = actualIds.length;

  console.log(`Preview card inventory: ${actualIds.length}/${EXPECTED_CARD_IDS.length} PASS`);

  console.log(`Preview card IDs: ${actualIds.join(", ")}`);
}

async function verifyAllCards() {
  const cards = page.locator(CARD_SELECTOR);

  for (let index = 0; index < EXPECTED_CARD_IDS.length; index += 1) {
    const card = cards.nth(index);

    await runStep(`Verify card ${index + 1} visibility`, async () => {
      await expect(card).toBeVisible({
        timeout: TIMEOUT,
      });

      await expect(card).toHaveAttribute("data-animation-preview-card", EXPECTED_CARD_IDS[index]);

      const styles = await card.evaluate((element) => {
        const style = getComputedStyle(element);

        return {
          opacity: Number(style.opacity),
          visibility: style.visibility,
          display: style.display,
        };
      });

      expect(styles.opacity).toBe(1);
      expect(styles.visibility).toBe("visible");
      expect(styles.display).not.toBe("none");

      diagnostics.visibleCards += 1;
    });

    await runStep(`Scroll to card ${index + 1}`, async () => {
      await card.scrollIntoViewIfNeeded({
        timeout: TIMEOUT,
      });

      await expect(card).toBeInViewport({
        timeout: TIMEOUT,
      });

      await expect(card).toBeVisible({
        timeout: TIMEOUT,
      });

      diagnostics.cardsReached += 1;

      assertPageHealthy();
    });
  }
}

/* ==================================================
   PROGRESSIVE REVEAL CONTENT
================================================== */

async function verifyRevealInventory() {
  const reveals = page.locator(REVEAL_SELECTOR);

  await expect(reveals).toHaveCount(EXPECTED_REVEAL_COUNT, {
    timeout: TIMEOUT,
  });

  diagnostics.revealCount = await reveals.count();

  console.log(`Reveal elements found: ${diagnostics.revealCount}`);
}

async function verifyRevealVisibility() {
  const reveals = page.locator(REVEAL_SELECTOR);

  const styles = await reveals.evaluateAll((elements) =>
    elements.map((element, index) => {
      const style = getComputedStyle(element);
      const bounds = element.getBoundingClientRect();

      return {
        index: index + 1,
        opacity: Number(style.opacity),
        visibility: style.visibility,
        display: style.display,
        width: bounds.width,
        height: bounds.height,
      };
    }),
  );

  console.log(JSON.stringify(styles, null, 2));

  expect(styles).toHaveLength(EXPECTED_REVEAL_COUNT);

  for (const style of styles) {
    expect(style.opacity, `Reveal ${style.index} opacity`).toBe(1);

    expect(style.visibility, `Reveal ${style.index} visibility`).toBe("visible");

    expect(style.display, `Reveal ${style.index} display`).not.toBe("none");

    expect(style.width).toBeGreaterThan(0);
    expect(style.height).toBeGreaterThan(0);

    diagnostics.visibleReveals += 1;
  }
}

/* ==================================================
   RESPONSIVE LAYOUT
================================================== */

async function verifyResponsiveOverflow() {
  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    document: document.documentElement.scrollWidth,
  }));

  diagnostics.viewportWidth = dimensions.viewport;
  diagnostics.documentWidth = dimensions.document;

  console.log(`Viewport width: ${dimensions.viewport}`);

  console.log(`Document width: ${dimensions.document}`);

  expect(dimensions.viewport).toBe(VIEWPORT.width);

  expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport + 1);
}

/* ==================================================
   VALIDATION STEP INVENTORY
================================================== */

function expectedStepInventory() {
  const steps = [
    "Verify production server",
    "Launch independent browser",
    "Create JavaScript-disabled context",
    "Verify JavaScript-disabled behaviour",
    "Create browser page",
    "Navigate to portfolio homepage",
    "Verify primary portfolio heading",
    "Verify animation framework heading",
    "Verify preview card inventory",
  ];

  for (let index = 0; index < EXPECTED_CARD_IDS.length; index += 1) {
    steps.push(`Verify card ${index + 1} visibility`, `Scroll to card ${index + 1}`);
  }

  steps.push(
    "Verify reveal elements inventory",
    "Verify reveal content visibility",
    "Verify responsive horizontal overflow",
    "Verify final page health",
    "Close browser context",
    "Close browser",
  );

  return steps;
}

function verifyStepInventory() {
  const expected = expectedStepInventory();

  assert.deepEqual(completedSteps, expected, "Progressive enhancement step inventory mismatch.");

  assert.equal(
    new Set(completedSteps).size,
    expected.length,
    "Duplicate validation steps detected.",
  );

  verifyScenarioCounts(completedSteps.length, completedSteps.length, 0, expected.length);

  console.log(`Step inventory: ${completedSteps.length}/${expected.length} PASS`);
}

/* ==================================================
   ACCEPTANCE DIAGNOSTICS
================================================== */

function verifyAcceptanceDiagnostics() {
  assert.equal(diagnostics.javaScriptDisabled, true);

  assert.equal(diagnostics.cardCount, EXPECTED_CARD_IDS.length);

  assert.equal(diagnostics.visibleCards, EXPECTED_CARD_IDS.length);

  assert.equal(diagnostics.cardsReached, EXPECTED_CARD_IDS.length);

  assert.equal(diagnostics.revealCount, EXPECTED_REVEAL_COUNT);

  assert.equal(diagnostics.visibleReveals, EXPECTED_REVEAL_COUNT);

  assert.equal(diagnostics.viewportWidth, VIEWPORT.width);

  assert.ok(diagnostics.documentWidth > 0, "Invalid document width.");

  assert.ok(
    diagnostics.documentWidth <= diagnostics.viewportWidth + 1,
    "Horizontal overflow detected.",
  );

  assert.ok(browserIdentity?.version, "Browser version evidence is missing.");

  assert.equal(browserIdentity.engine, engineName);

  assert.equal(cleanupPassed, true, "Browser resource cleanup failed.");

  assert.equal(failures.length, 0, "Validation failures were recorded.");

  assertPageHealthy();
}

/* ==================================================
   RESOURCE CLEANUP
================================================== */

async function cleanup() {
  let success = true;

  if (context) {
    try {
      await runStep("Close browser context", () => context.close());
    } catch (error) {
      success = false;

      recordFailure("Close browser context", error);
    } finally {
      context = null;
    }
  }

  if (browser) {
    try {
      await runStep("Close browser", () => browser.close());
    } catch (error) {
      success = false;

      recordFailure("Close browser", error);
    } finally {
      browser = null;
    }
  }

  page = null;

  return success;
}

/* ==================================================
   FINAL ACCEPTANCE REPORT
================================================== */

function printFinalSummary() {
  heading("PROGRESSIVE ENHANCEMENT SUMMARY");

  const runtimeErrors = pageHealth?.runtimeErrors.length ?? 0;

  const crashes = pageHealth?.crashes.length ?? 0;

  console.log(`Browser: ${browserIdentity?.engine || engineName}`);

  console.log(`Browser version: ${browserIdentity?.version || "unknown"}`);

  console.log(`Scenario: ${SCENARIO_ID}`);

  console.log(`Expected steps: ${expectedStepInventory().length}`);

  console.log(`Completed steps: ${completedSteps.length}`);

  console.log(`JavaScript disabled: ${diagnostics.javaScriptDisabled}`);

  console.log(`Preview cards: ${diagnostics.cardCount}`);

  console.log(`Visible cards: ${diagnostics.visibleCards}`);

  console.log(`Cards reached: ${diagnostics.cardsReached}`);

  console.log(`Reveal elements: ${diagnostics.revealCount}`);

  console.log(`Visible reveals: ${diagnostics.visibleReveals}`);

  console.log(`Viewport width: ${diagnostics.viewportWidth}`);

  console.log(`Document width: ${diagnostics.documentWidth}`);

  console.log(`Page crashed: ${crashes > 0}`);

  console.log(`Runtime errors: ${runtimeErrors}`);

  console.log(`Recorded failures: ${failures.length}`);

  console.log(`Resource cleanup: ${cleanupPassed ? "PASS" : "FAIL"}`);

  for (const failure of failures) {
    console.log(`Failure step: ${failure.step}`);

    console.log(`Failure message: ${failure.message}`);
  }

  if (validationPassed) {
    const result = {
      engine: browserIdentity.engine,
      version: browserIdentity.version,
      scenario: SCENARIO_ID,

      expectedSteps: expectedStepInventory().length,

      completedSteps: completedSteps.length,

      javaScriptDisabled: diagnostics.javaScriptDisabled,

      cardCount: diagnostics.cardCount,

      visibleCards: diagnostics.visibleCards,

      cardsReached: diagnostics.cardsReached,

      revealCount: diagnostics.revealCount,

      visibleReveals: diagnostics.visibleReveals,

      viewportWidth: diagnostics.viewportWidth,

      documentWidth: diagnostics.documentWidth,

      runtimeErrors,
      crashes,

      recordedFailures: failures.length,

      cleanupPassed,

      status: "PASS",
    };

    console.log(`PROGRESSIVE_RESULT ${JSON.stringify(result)}`);
  }

  console.log(`${SCENARIO_ID}: ${validationPassed ? "PASS" : "FAIL"}`);

  console.log(`FINAL RESULT: ${validationPassed ? "PASS" : "NOT ACCEPTED"}`);

  process.exitCode = validationPassed ? 0 : 1;
}

/* ==================================================
   MAIN VALIDATION
================================================== */

async function main() {
  validateArguments();

  heading("PROGRESSIVE ENHANCEMENT VALIDATION");

  console.log(`Scenario: ${SCENARIO_ID}`);
  console.log(`Requested browser: ${engineName}`);
  console.log(`Target: ${baseURL}`);
  console.log(`Generated: ${new Date().toISOString()}`);

  try {
    await runStep("Verify production server", verifyServer);

    await runStep("Launch independent browser", async () => {
      browser = await launchValidationBrowser({
        timeout: TIMEOUT,
      });

      browserIdentity = verifyBrowserIdentity(browser, engineName);

      console.log(`Verified browser engine: ${browserIdentity.engine}`);

      console.log(`Browser version: ${browserIdentity.version}`);
    });

    await runStep("Create JavaScript-disabled context", async () => {
      context = await browser.newContext({
        javaScriptEnabled: false,

        reducedMotion: "no-preference",

        viewport: {
          ...VIEWPORT,
        },
      });

      context.setDefaultTimeout(TIMEOUT);

      context.setDefaultNavigationTimeout(TIMEOUT);
    });

    await runStep("Verify JavaScript-disabled behaviour", verifyJavaScriptDisabled);

    await runStep("Create browser page", async () => {
      page = await context.newPage();

      attachPageHealthMonitoring();
    });

    await runStep("Navigate to portfolio homepage", navigateToPortfolio);

    await runStep("Verify primary portfolio heading", verifyPrimaryHeading);

    await runStep("Verify animation framework heading", verifyFrameworkHeading);

    await runStep("Verify preview card inventory", verifyCardInventory);

    await verifyAllCards();

    await runStep("Verify reveal elements inventory", verifyRevealInventory);

    await runStep("Verify reveal content visibility", verifyRevealVisibility);

    await runStep("Verify responsive horizontal overflow", verifyResponsiveOverflow);

    await runStep("Verify final page health", async () => {
      assertPageHealthy();
    });

    validationPassed = true;
  } catch (error) {
    recordFailure(activeStep, error);

    validationPassed = false;
  } finally {
    cleanupPassed = await cleanup();

    if (!cleanupPassed) {
      validationPassed = false;
    }

    if (pageHealth) {
      try {
        assertPageHealthy();
      } catch (error) {
        recordFailure("Post-cleanup page health verification", error);

        validationPassed = false;
      }
    } else {
      validationPassed = false;
    }
  }

  if (validationPassed) {
    try {
      verifyStepInventory();

      verifyAcceptanceDiagnostics();
    } catch (error) {
      recordFailure("Final acceptance reconciliation", error);

      validationPassed = false;
    }
  }

  printFinalSummary();
}

/* ==================================================
   EXECUTION WATCHDOG
================================================== */

const watchdog = setTimeout(() => {
  console.error(`BLOCKED: Total execution timeout of ${TOTAL_TIMEOUT}ms exceeded.`);

  console.error(`Last active step: ${activeStep}`);

  console.error("FINAL RESULT: NOT ACCEPTED");

  process.exit(2);
}, TOTAL_TIMEOUT);

/* ==================================================
   EXECUTION ENTRY POINT
================================================== */

main()
  .catch((error) => {
    recordFailure(activeStep, error);

    console.error("FINAL RESULT: NOT ACCEPTED");

    process.exitCode = 1;
  })
  .finally(() => {
    clearTimeout(watchdog);
  });
