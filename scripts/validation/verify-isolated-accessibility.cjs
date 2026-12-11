const { chromium, firefox, webkit, expect } = require("@playwright/test");
const { AxeBuilder } = require("@axe-core/playwright");

const BASE_URL = process.env.PORTFOLIO_TEST_URL || "http://localhost:3000";

const TIMEOUT = 10000;
const SCAN_TIMEOUT = 60000;
const TOTAL_TIMEOUT = 120000;

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

const BROWSERS = {
  chromium,
  firefox,
  webkit,
};

const SCENARIOS = {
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
};

const engineName = process.argv[2] || "firefox";
const scenarioId = process.argv[3] || "AC-018";
const analysisMode = process.argv[4] || "standard";

let browser = null;
let context = null;
let page = null;

let activeStep = "Initialization";
let completedSteps = 0;

let pageCrashed = false;
let validationPassed = false;
let failure = null;

const runtimeErrors = [];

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

  completedSteps += 1;

  console.log(`PASS: ${label} (${Date.now() - startedAt}ms)`);

  return result;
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

async function verifyServer() {
  const response = await fetch(BASE_URL, {
    signal: AbortSignal.timeout(TIMEOUT),
  });

  expect(response.status).toBe(200);

  await response.arrayBuffer();

  console.log(`Application response: HTTP ${response.status}`);
}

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

async function selectTheme(theme) {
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
}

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

  await expect(
    dialog.getByRole("navigation", {
      name: "Mobile primary navigation",
    }),
  ).toBeVisible();

  await expect(
    dialog.getByRole("button", {
      name: "Close navigation menu",
    }),
  ).toBeVisible();

  console.log("Native dialog state: OPEN");
  console.log("Native modal state: TRUE");
  console.log("Dialog accessible name: PASS");
  console.log("Mobile navigation visibility: PASS");
}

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
  }));
}

async function runAccessibilityScan() {
  const builder = new AxeBuilder({
    page,
  }).withTags(WCAG_TAGS);

  if (analysisMode === "legacy") {
    if (typeof builder.setLegacyMode !== "function") {
      throw new Error("Installed AxeBuilder does not support legacy mode.");
    }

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
  console.log("");
  console.log("========================================");
  console.log("AXE ACCESSIBILITY RESULTS");
  console.log("========================================");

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

async function cleanup() {
  let cleanupPassed = true;

  if (context) {
    try {
      await runStep("Close browser context", () => context.close());
    } catch (error) {
      cleanupPassed = false;

      console.error(`CONTEXT CLEANUP ERROR: ${error.message}`);
    } finally {
      context = null;
    }
  }

  if (browser) {
    try {
      await runStep("Close browser", () => browser.close());
    } catch (error) {
      cleanupPassed = false;

      console.error(`BROWSER CLEANUP ERROR: ${error.message}`);
    } finally {
      browser = null;
    }
  }

  return cleanupPassed;
}

async function main() {
  if (!Object.hasOwn(BROWSERS, engineName)) {
    throw new Error(`Unsupported browser: ${engineName}`);
  }

  if (!Object.hasOwn(SCENARIOS, scenarioId)) {
    throw new Error(`Unsupported scenario: ${scenarioId}`);
  }

  if (!["standard", "legacy"].includes(analysisMode)) {
    throw new Error(`Unsupported analysis mode: ${analysisMode}`);
  }

  const browserType = BROWSERS[engineName];
  const scenario = SCENARIOS[scenarioId];

  console.log("========================================");
  console.log("ISOLATED ACCESSIBILITY VALIDATION");
  console.log("========================================");

  console.log(`Scenario: ${scenarioId}`);

  console.log(`Description: ${scenario.description}`);

  console.log(`Requested browser: ${engineName}`);
  console.log(`Analysis mode: ${analysisMode}`);
  console.log(`Target: ${BASE_URL}`);

  console.log(`Generated: ${new Date().toISOString()}`);

  printMemory("initial");

  try {
    await runStep("Verify production server", verifyServer);

    browser = await runStep("Launch independent browser", () =>
      browserType.launch({
        headless: true,
        timeout: TIMEOUT,
      }),
    );

    const actualEngine = browser.browserType().name();

    console.log(`Actual browser engine: ${actualEngine}`);

    console.log(`Browser version: ${browser.version()}`);

    expect(actualEngine).toBe(engineName);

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

    page.on("crash", () => {
      pageCrashed = true;

      console.error(`PAGE CRASH during: ${activeStep}`);
    });

    page.on("pageerror", (error) => {
      runtimeErrors.push(error.message);

      console.error(`PAGE ERROR: ${error.message}`);
    });

    await runStep("Navigate to portfolio homepage", async () => {
      const response = await page.goto(BASE_URL, {
        waitUntil: "domcontentloaded",
        timeout: TIMEOUT,
      });

      expect(response).not.toBeNull();

      expect([200, 304]).toContain(response.status());
    });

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

    await runStep("Wait for animation control hydration", async () => {
      await expect(page.locator(".animation-preference-control")).toHaveAttribute(
        "data-hydrated",
        "true",
        {
          timeout: TIMEOUT,
        },
      );
    });

    await runStep(`Select ${scenario.theme} theme`, () => selectTheme(scenario.theme));

    if (scenario.drawer) {
      await runStep("Open mobile navigation drawer", openMobileDrawer, 20000);
    }

    await runStep("Wait for visual stability", waitForVisualStability, 15000);

    await runStep("Collect pre-scan page diagnostics", async () => {
      const diagnostics = await collectPageDiagnostics();

      console.log(JSON.stringify(diagnostics, null, 2));

      expect(diagnostics.theme).toBe(scenario.theme);

      expect(diagnostics.documentWidth).toBeLessThanOrEqual(diagnostics.viewportWidth + 1);

      if (scenario.drawer) {
        expect(diagnostics.dialogCount).toBe(1);

        expect(diagnostics.openDialogCount).toBe(1);

        expect(diagnostics.mobileDrawerModal).toBe(true);
      } else {
        expect(diagnostics.dialogCount).toBe(0);
      }

      if (analysisMode === "legacy") {
        expect(diagnostics.iframeCount).toBe(0);
      }
    });

    const result = await runStep(
      "Execute axe accessibility scan",
      runAccessibilityScan,
      SCAN_TIMEOUT,
    );

    printAccessibilityResults(result);

    await runStep("Verify accessibility acceptance", async () => {
      expect(result.passes.length).toBeGreaterThan(0);

      expect(result.violations, JSON.stringify(result.violations, null, 2)).toEqual([]);

      expect(pageCrashed).toBe(false);

      expect(runtimeErrors).toEqual([]);

      if (scenario.drawer || analysisMode === "legacy") {
        const diagnostics = await collectPageDiagnostics();

        if (scenario.drawer) {
          expect(diagnostics.mobileDrawerModal).toBe(true);

          expect(diagnostics.dialogCount).toBe(1);
        }

        if (analysisMode === "legacy") {
          expect(diagnostics.iframeCount).toBe(0);
        }
      }
    });

    validationPassed = true;
  } catch (error) {
    failure = {
      step: activeStep,
      message: error.message,
    };

    console.error("");

    console.error(`FAILED STEP: ${failure.step}`);

    console.error(error);

    validationPassed = false;
  } finally {
    const cleanupPassed = await cleanup();

    validationPassed =
      validationPassed && cleanupPassed && !pageCrashed && runtimeErrors.length === 0;
  }

  console.log("");
  console.log("========================================");
  console.log("FINAL ACCESSIBILITY VALIDATION SUMMARY");
  console.log("========================================");

  console.log(`Browser: ${engineName}`);
  console.log(`Scenario: ${scenarioId}`);
  console.log(`Analysis mode: ${analysisMode}`);
  console.log(`Completed steps: ${completedSteps}`);
  console.log(`Page crashed: ${pageCrashed}`);

  console.log(`Runtime errors: ${runtimeErrors.length}`);

  if (failure) {
    console.log(`Failure step: ${failure.step}`);

    console.log(`Failure message: ${failure.message}`);
  }

  console.log(`${scenarioId}: ${validationPassed ? "PASS" : "FAIL"}`);

  console.log(`FINAL RESULT: ${validationPassed ? "PASS" : "NOT ACCEPTED"}`);

  process.exitCode = validationPassed ? 0 : 1;
}

const watchdog = setTimeout(() => {
  console.error(`BLOCKED: Total execution timeout of ${TOTAL_TIMEOUT}ms exceeded.`);

  console.error(`Last active step: ${activeStep}`);

  console.error("FINAL RESULT: NOT ACCEPTED");

  process.exit(2);
}, TOTAL_TIMEOUT);

main()
  .catch((error) => {
    console.error(error);

    console.error("FINAL RESULT: NOT ACCEPTED");

    process.exitCode = 1;
  })
  .finally(() => {
    watchdog.unref();
  });
