"use strict";

const assert = require("node:assert/strict");
const { expect } = require("@playwright/test");
const { AxeBuilder } = require("@axe-core/playwright");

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

const TIMEOUT = 10000;
const SCAN_TIMEOUT = 60000;
const TOTAL_TIMEOUT = 120000;

const WCAG_TAGS = Object.freeze(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]);

const SCENARIOS = Object.freeze({
  "AC-018": {
    description: "Dark theme accessibility",
    theme: "dark",
    mobile: false,
    drawer: false,
  },

  "AC-019": {
    description: "Light theme accessibility",
    theme: "light",
    mobile: false,
    drawer: false,
  },

  "SH-025": {
    description: "Light theme accessibility",
    theme: "light",
    mobile: false,
    drawer: false,
  },

  "SH-026": {
    description: "Dark theme accessibility",
    theme: "dark",
    mobile: false,
    drawer: false,
  },

  "SH-027": {
    description: "Mobile drawer accessibility",
    theme: "dark",
    mobile: true,
    drawer: true,
  },
});

const scenarioId = process.argv[3] || "AC-018";
const analysisMode = process.argv[4] || "standard";

let engineName = null;
let baseURL = null;

let browser = null;
let context = null;
let page = null;

let browserIdentity = null;
let pageHealth = null;
let accessibilityResult = null;

let activeStep = "Initialization";

let validationPassed = false;

const completedSteps = [];
const failures = [];

/* ==================================================
   LOGGING
================================================== */

function heading(title) {
  console.log("");
  console.log("========================================");
  console.log(title);
  console.log("========================================");
}

function printMemory(label) {
  const memory = process.memoryUsage();

  const toMB = (bytes) => Math.round((bytes / 1024 / 1024) * 100) / 100;

  console.log(
    `MEMORY ${label}: ${JSON.stringify({
      rssMB: toMB(memory.rss),
      heapUsedMB: toMB(memory.heapUsed),
      heapTotalMB: toMB(memory.heapTotal),
      externalMB: toMB(memory.external),
    })}`,
  );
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
  engineName = resolveBrowserName(process.argv[2] || process.env.PORTFOLIO_TEST_BROWSER);

  baseURL = resolveBaseURL();

  assert.ok(
    Object.hasOwn(SCENARIOS, scenarioId),
    `Unsupported accessibility scenario: ${scenarioId}`,
  );

  assert.ok(
    ["standard", "legacy"].includes(analysisMode),
    `Unsupported analysis mode: ${analysisMode}`,
  );

  assert.ok(process.argv.length <= 5, "Unexpected accessibility validator arguments.");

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

async function runStep(label, operation, timeout = TIMEOUT) {
  activeStep = label;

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
   VISUAL STABILITY
================================================== */

async function waitForVisualStability() {
  await page.evaluate(async () => {
    if (document.fonts) {
      await document.fonts.ready;
    }
  });

  await page.waitForFunction(
    () => {
      const runningAnimations = document.getAnimations().filter((animation) => {
        return (
          animation.playState === "running" &&
          animation.effect?.getComputedTiming().endTime !== Infinity
        );
      });

      return runningAnimations.length === 0;
    },
    undefined,
    {
      timeout: TIMEOUT,
    },
  );

  await page.evaluate(
    () =>
      new Promise((resolve) => {
        requestAnimationFrame(() => {
          requestAnimationFrame(resolve);
        });
      }),
  );
}

/* ==================================================
   THEME AND HYDRATION
================================================== */

async function waitForHydration() {
  await expect(page.locator(".animation-preference-control")).toHaveAttribute(
    "data-hydrated",
    "true",
    {
      timeout: TIMEOUT,
    },
  );

  await expect(page.locator('.theme-switcher[data-hydrated="true"]')).toBeVisible({
    timeout: TIMEOUT,
  });

  console.log("Animation hydration: PASS");
  console.log("Theme hydration: PASS");
}

async function selectTheme(theme) {
  assert.ok(["dark", "light"].includes(theme), `Unsupported theme: ${theme}`);

  const button = page.locator(".theme-option").filter({
    hasText: new RegExp(`^${theme}$`, "i"),
  });

  await expect(button).toBeVisible({
    timeout: TIMEOUT,
  });

  await expect(button).toBeEnabled({
    timeout: TIMEOUT,
  });

  await button.click({
    timeout: TIMEOUT,
  });

  await expect(page.locator("html")).toHaveAttribute("data-theme", theme, {
    timeout: TIMEOUT,
  });

  console.log(`Resolved theme: ${theme}`);
}

/* ==================================================
   MOBILE NAVIGATION
================================================== */

async function openMobileDrawer() {
  const menuButton = page
    .getByRole("button", {
      name: /open.*(?:navigation|menu)/i,
    })
    .first();

  await expect(menuButton).toBeVisible({
    timeout: TIMEOUT,
  });

  await expect(menuButton).toBeEnabled({
    timeout: TIMEOUT,
  });

  await menuButton.click({
    timeout: TIMEOUT,
  });

  const dialog = page.locator("dialog#portfolio-mobile-navigation");

  await expect(dialog).toHaveCount(1);

  await expect(dialog).toBeVisible({
    timeout: TIMEOUT,
  });

  await expect(dialog).toHaveRole("dialog");

  await expect(dialog).toHaveAccessibleName("Portfolio navigation");

  await expect
    .poll(
      () =>
        dialog.evaluate(
          (element) =>
            element instanceof HTMLDialogElement && element.open && element.matches(":modal"),
        ),
      {
        timeout: TIMEOUT,
        message: "Mobile navigation must be an open native modal dialog.",
      },
    )
    .toBe(true);

  const navigation = dialog.getByRole("navigation", {
    name: "Mobile primary navigation",
  });

  const closeButton = dialog.getByRole("button", {
    name: "Close navigation menu",
  });

  await expect(navigation).toBeVisible();

  await expect(closeButton).toBeVisible();

  await expect(closeButton).toBeEnabled();

  await expect(closeButton).toBeFocused({
    timeout: TIMEOUT,
  });

  await expect(menuButton).toHaveAttribute("aria-expanded", "true");

  console.log("Native dialog state: OPEN");
  console.log("Native modal state: TRUE");
  console.log("Dialog accessible name: PASS");
  console.log("Mobile navigation visibility: PASS");
  console.log("Initial drawer focus: PASS");
  console.log("Menu expanded state: PASS");
}

/* ==================================================
   PAGE DIAGNOSTICS
================================================== */

async function collectPageDiagnostics() {
  return page.evaluate(() => ({
    title: document.title,

    theme: document.documentElement.dataset.theme,

    motion: document.documentElement.dataset.motion,

    viewportWidth: document.documentElement.clientWidth,

    documentWidth: document.documentElement.scrollWidth,

    iframeCount: document.querySelectorAll("iframe").length,

    elementCount: document.querySelectorAll("*").length,

    activeElement: document.activeElement?.outerHTML.slice(0, 500),

    dialogCount: document.querySelectorAll("dialog:modal").length,

    openDialogCount: document.querySelectorAll("dialog[open]").length,

    mobileDrawerModal:
      document.querySelector("dialog#portfolio-mobile-navigation")?.matches(":modal") ?? false,

    focusInsideDrawer:
      document
        .querySelector("dialog#portfolio-mobile-navigation")
        ?.contains(document.activeElement) ?? false,
  }));
}

function verifyPageDiagnostics(diagnostics, scenario) {
  expect(diagnostics.theme).toBe(scenario.theme);

  expect(diagnostics.viewportWidth).toBeGreaterThan(0);

  expect(diagnostics.documentWidth).toBeLessThanOrEqual(diagnostics.viewportWidth + 1);

  if (scenario.drawer) {
    expect(diagnostics.dialogCount).toBe(1);

    expect(diagnostics.openDialogCount).toBe(1);

    expect(diagnostics.mobileDrawerModal).toBe(true);

    expect(diagnostics.focusInsideDrawer).toBe(true);
  } else {
    expect(diagnostics.dialogCount).toBe(0);
  }

  if (analysisMode === "legacy") {
    expect(diagnostics.iframeCount).toBe(0);
  }
}

/* ==================================================
   ACCESSIBILITY SCANNING
================================================== */

async function runAccessibilityScan() {
  const builder = new AxeBuilder({
    page,
  }).withTags([...WCAG_TAGS]);

  if (analysisMode === "legacy") {
    assert.equal(
      typeof builder.setLegacyMode,
      "function",
      "Installed AxeBuilder does not support legacy mode.",
    );

    builder.setLegacyMode(true);
  }

  console.log(`Axe analysis mode: ${analysisMode}`);

  console.log(`WCAG tags: ${WCAG_TAGS.join(", ")}`);

  printMemory("before axe");

  const result = await builder.analyze();

  printMemory("after axe");

  return result;
}

function printAccessibilityResults(result) {
  heading("AXE ACCESSIBILITY RESULTS");

  console.log(`Passed rules: ${result.passes.length}`);

  console.log(`Violations: ${result.violations.length}`);

  console.log(`Manual review candidates: ${result.incomplete.length}`);

  console.log(`Inapplicable rules: ${result.inapplicable.length}`);

  console.log(`Axe version: ${result.testEngine?.version || "unknown"}`);

  for (const violation of result.violations) {
    console.log("");

    console.log(`RULE: ${violation.id}`);
    console.log(`IMPACT: ${violation.impact}`);

    console.log(`DESCRIPTION: ${violation.description}`);

    console.log(`HELP: ${violation.help}`);
    console.log(`HELP URL: ${violation.helpUrl}`);

    for (const node of violation.nodes) {
      console.log(`TARGET: ${JSON.stringify(node.target)}`);

      console.log(`HTML: ${node.html}`);

      console.log(`FAILURE: ${node.failureSummary || "Unavailable"}`);
    }
  }

  for (const item of result.incomplete) {
    console.log("");

    console.log(`MANUAL REVIEW: ${item.id} | ${item.help}`);

    for (const node of item.nodes) {
      console.log(`TARGET: ${JSON.stringify(node.target)}`);
    }
  }
}

/* ==================================================
   SCENARIO STEP INVENTORY
================================================== */

function expectedStepInventory(scenario) {
  const steps = [
    "Verify production server",
    "Launch independent browser",
    "Create browser context",
    "Create browser page",
    "Navigate to portfolio homepage",
    "Verify portfolio content",
    "Wait for application hydration",
    `Select ${scenario.theme} theme`,
  ];

  if (scenario.drawer) {
    steps.push("Open mobile navigation drawer");
  }

  steps.push(
    "Wait for visual stability",
    "Collect pre-scan page diagnostics",
    "Execute axe accessibility scan",
    "Verify accessibility acceptance",
    "Close browser context",
    "Close browser",
  );

  return steps;
}

function verifyStepInventory(scenario) {
  const expected = expectedStepInventory(scenario);

  assert.deepEqual(completedSteps, expected, "Accessibility validation step inventory mismatch.");

  assert.equal(
    new Set(completedSteps).size,
    expected.length,
    "Duplicate accessibility validation steps detected.",
  );

  verifyScenarioCounts(completedSteps.length, completedSteps.length, 0, expected.length);

  console.log(`Step inventory: ${completedSteps.length}/${expected.length} PASS`);
}

/* ==================================================
   RESOURCE CLEANUP
================================================== */

async function cleanup() {
  let cleanupPassed = true;

  if (context) {
    try {
      await runStep("Close browser context", () => context.close());
    } catch (error) {
      cleanupPassed = false;

      recordFailure("Close browser context", error);
    } finally {
      context = null;
    }
  }

  if (browser) {
    try {
      await runStep("Close browser", () => browser.close());
    } catch (error) {
      cleanupPassed = false;

      recordFailure("Close browser", error);
    } finally {
      browser = null;
    }
  }

  page = null;

  return cleanupPassed;
}

/* ==================================================
   FINAL ACCEPTANCE REPORT
================================================== */

function printFinalSummary(scenario) {
  heading("FINAL ACCESSIBILITY VALIDATION SUMMARY");

  const runtimeErrors = pageHealth?.runtimeErrors.length ?? 0;

  const crashes = pageHealth?.crashes.length ?? 0;

  console.log(`Browser: ${browserIdentity?.engine || engineName}`);

  console.log(`Browser version: ${browserIdentity?.version || "unknown"}`);

  console.log(`Scenario: ${scenarioId}`);

  console.log(`Analysis mode: ${analysisMode}`);

  console.log(`Expected steps: ${expectedStepInventory(scenario).length}`);

  console.log(`Completed steps: ${completedSteps.length}`);

  console.log(`Page crashed: ${crashes > 0}`);

  console.log(`Runtime errors: ${runtimeErrors}`);

  console.log(`Recorded failures: ${failures.length}`);

  for (const failure of failures) {
    console.log(`Failure step: ${failure.step}`);

    console.log(`Failure message: ${failure.message}`);
  }

  if (validationPassed) {
    const result = {
      engine: browserIdentity.engine,

      version: browserIdentity.version,

      scenario: scenarioId,

      mode: analysisMode,

      expectedSteps: expectedStepInventory(scenario).length,

      completedSteps: completedSteps.length,

      passedRules: accessibilityResult.passes.length,

      violations: accessibilityResult.violations.length,

      manualReviewCandidates: accessibilityResult.incomplete.length,

      inapplicableRules: accessibilityResult.inapplicable.length,

      runtimeErrors,

      crashes,

      cleanupPassed: true,

      status: "PASS",
    };

    console.log(`ACCESSIBILITY_RESULT ${JSON.stringify(result)}`);
  }

  console.log(`${scenarioId}: ${validationPassed ? "PASS" : "FAIL"}`);

  console.log(`FINAL RESULT: ${validationPassed ? "PASS" : "NOT ACCEPTED"}`);

  process.exitCode = validationPassed ? 0 : 1;
}

/* ==================================================
   MAIN VALIDATION
================================================== */

async function main() {
  validateArguments();

  const scenario = SCENARIOS[scenarioId];

  heading("ISOLATED ACCESSIBILITY VALIDATION");

  console.log(`Scenario: ${scenarioId}`);

  console.log(`Description: ${scenario.description}`);

  console.log(`Requested browser: ${engineName}`);

  console.log(`Analysis mode: ${analysisMode}`);

  console.log(`Target: ${baseURL}`);

  console.log(`Generated: ${new Date().toISOString()}`);

  printMemory("initial");

  try {
    await runStep("Verify production server", verifyServer, TIMEOUT + 1000);

    browser = await runStep(
      "Launch independent browser",
      () =>
        launchValidationBrowser({
          timeout: TIMEOUT,
        }),
      TIMEOUT + 1000,
    );

    browserIdentity = verifyBrowserIdentity(browser, engineName);

    console.log(`Verified browser engine: ${browserIdentity.engine}`);

    console.log(`Browser version: ${browserIdentity.version}`);

    context = await runStep("Create browser context", () =>
      browser.newContext({
        viewport: scenario.mobile
          ? {
              width: 390,
              height: 844,
            }
          : {
              width: 1440,
              height: 900,
            },

        javaScriptEnabled: true,

        colorScheme: "dark",

        reducedMotion: "no-preference",
      }),
    );

    context.setDefaultTimeout(TIMEOUT);

    context.setDefaultNavigationTimeout(TIMEOUT);

    page = await runStep("Create browser page", () => context.newPage());

    attachPageHealthMonitoring();

    await runStep(
      "Navigate to portfolio homepage",
      async () => {
        const response = await page.goto(baseURL, {
          waitUntil: "domcontentloaded",

          timeout: TIMEOUT,
        });

        expect(response).not.toBeNull();

        expect([200, 304]).toContain(response.status());
      },
      TIMEOUT + 1000,
    );

    await runStep("Verify portfolio content", async () => {
      await expect(
        page.getByRole("heading", {
          name: "Upetha Laksiluni",

          exact: true,
        }),
      ).toBeVisible({
        timeout: TIMEOUT,
      });
    });

    await runStep("Wait for application hydration", waitForHydration, 20000);

    await runStep(`Select ${scenario.theme} theme`, () => selectTheme(scenario.theme), 20000);

    if (scenario.drawer) {
      await runStep("Open mobile navigation drawer", openMobileDrawer, 20000);
    }

    await runStep("Wait for visual stability", waitForVisualStability, 15000);

    await runStep("Collect pre-scan page diagnostics", async () => {
      const diagnostics = await collectPageDiagnostics();

      console.log(JSON.stringify(diagnostics, null, 2));

      verifyPageDiagnostics(diagnostics, scenario);

      assertPageHealthy();
    });

    accessibilityResult = await runStep(
      "Execute axe accessibility scan",
      runAccessibilityScan,
      SCAN_TIMEOUT,
    );

    printAccessibilityResults(accessibilityResult);

    await runStep("Verify accessibility acceptance", async () => {
      expect(accessibilityResult.passes.length).toBeGreaterThan(0);

      expect(
        accessibilityResult.violations,
        JSON.stringify(accessibilityResult.violations, null, 2),
      ).toEqual([]);

      const diagnostics = await collectPageDiagnostics();

      verifyPageDiagnostics(diagnostics, scenario);

      assertPageHealthy();

      if (accessibilityResult.incomplete.length > 0) {
        console.warn("Manual accessibility review candidates remain.");
      }
    });

    validationPassed = true;
  } catch (error) {
    recordFailure(activeStep, error);

    validationPassed = false;
  } finally {
    const cleanupPassed = await cleanup();

    if (!cleanupPassed) {
      validationPassed = false;
    }

    if (pageHealth) {
      try {
        assertPageHealthy();
      } catch (error) {
        recordFailure("Final page health verification", error);

        validationPassed = false;
      }
    } else {
      validationPassed = false;
    }
  }

  if (validationPassed) {
    try {
      verifyStepInventory(scenario);

      assert.ok(browserIdentity?.version, "Browser version evidence is missing.");

      assert.equal(failures.length, 0, "Validation failures were recorded.");
    } catch (error) {
      recordFailure("Final acceptance reconciliation", error);

      validationPassed = false;
    }
  }

  printFinalSummary(scenario);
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
