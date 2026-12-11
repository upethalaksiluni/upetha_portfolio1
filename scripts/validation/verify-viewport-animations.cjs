"use strict";

const assert = require("node:assert/strict");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { expect } = require("@playwright/test");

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

const BASE_URL = resolveBaseURL();

const TIMEOUT = 8000;

const EXPECTED_SCENARIOS = 13;

const PROGRESSIVE_TIMEOUT = 150000;

const REVEAL_SELECTOR = ".viewport-reveal";

const CARD_SELECTOR = "[data-animation-preview-card]";

const EXPECTED_IDS = Object.freeze(
  Array.from(
    { length: EXPECTED_SCENARIOS },
    (_, index) => `VA-${String(index + 1).padStart(3, "0")}`,
  ),
);

const PROGRESSIVE_REQUIREMENTS = Object.freeze({
  scenario: "VA-013",
  expectedSteps: 27,
  completedSteps: 27,
  javaScriptDisabled: true,
  cardCount: 6,
  visibleCards: 6,
  cardsReached: 6,
  revealCount: 9,
  visibleReveals: 9,
  viewportWidth: 390,
  runtimeErrors: 0,
  crashes: 0,
  recordedFailures: 0,
  cleanupPassed: true,
  status: "PASS",
});

/* ==================================================
   EXECUTION STATE
================================================== */

const results = [];

let scenarioHealth = [];

let suiteIdentity;

let progressiveResult = null;

/* ==================================================
   SCENARIO EXECUTION
================================================== */

async function runTest(id, name, callback) {
  const startedAt = Date.now();

  scenarioHealth = [];

  console.log(`START ${id}: ${name}`);

  try {
    assert.ok(EXPECTED_IDS.includes(id), `Unexpected scenario ID: ${id}`);

    assert.ok(!results.some((result) => result.id === id), `Duplicate scenario ID: ${id}`);

    await callback();

    if (id !== "VA-013") {
      assert.ok(scenarioHealth.length > 0, `No monitored browser page for ${id}.`);
    } else {
      assert.ok(progressiveResult, "VA-013 structured acceptance evidence is missing.");
    }

    for (const health of scenarioHealth) {
      health.assertHealthy();
    }

    const durationMs = Date.now() - startedAt;

    results.push({
      id,
      name,
      passed: true,
      durationMs,
    });

    console.log(`PASS ${id}: ${name} (${durationMs}ms)`);
  } catch (error) {
    const durationMs = Date.now() - startedAt;

    results.push({
      id,
      name,
      passed: false,
      durationMs,
    });

    console.error(`FAIL ${id}: ${name} (${durationMs}ms)`);

    console.error(error);
  } finally {
    scenarioHealth = [];
  }
}

/* ==================================================
   BROWSER CONTEXT
================================================== */

async function createContext(browser, options = {}) {
  const {
    preference = "system",

    reducedMotion = "no-preference",

    viewport = {
      width: 1440,
      height: 900,
    },

    javaScriptEnabled = true,
  } = options;

  return browser.newContext({
    viewport,

    reducedMotion,

    javaScriptEnabled,

    storageState: {
      cookies: [],

      origins: [
        {
          origin: BASE_URL,

          localStorage: [
            {
              name: "upetha-portfolio-animation",

              value: preference,
            },
          ],
        },
      ],
    },
  });
}

/* ==================================================
   PAGE PREPARATION
================================================== */

async function preparePage(context) {
  const page = await context.newPage();

  const health = observePageHealth(page);

  scenarioHealth.push(health);

  const errors = health.runtimeErrors;

  await page.addInitScript(() => {
    window.__portfolioAnimationEvents = [];

    for (const eventType of ["animationstart", "animationend", "animationcancel"]) {
      document.addEventListener(eventType, (event) => {
        if (event.animationName.startsWith("portfolio-reveal-")) {
          window.__portfolioAnimationEvents.push({
            type: event.type,

            name: event.animationName,

            card:
              event.target
                .querySelector("[data-animation-preview-card]")
                ?.getAttribute("data-animation-preview-card") ?? null,

            time: performance.now(),
          });
        }
      });
    }
  });

  const response = await page.goto(BASE_URL, {
    waitUntil: "domcontentloaded",

    timeout: TIMEOUT,
  });

  expect(response).not.toBeNull();

  expect(response?.status()).toBe(200);

  await expect(page.locator('.animation-preference-control[data-hydrated="true"]')).toBeVisible({
    timeout: TIMEOUT,
  });

  return {
    page,
    errors,
  };
}

/* ==================================================
   ANIMATION UTILITIES
================================================== */

async function getEvents(page) {
  return page.evaluate(() => window.__portfolioAnimationEvents);
}

async function visitAllCards(page) {
  const cards = page.locator(CARD_SELECTOR);

  await expect(cards).toHaveCount(6);

  for (const card of await cards.all()) {
    await card.scrollIntoViewIfNeeded();

    await expect(card).toBeVisible();

    await expect(card).toBeInViewport();
  }
}

async function assertNoOverflow(page) {
  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,

    document: document.documentElement.scrollWidth,
  }));

  expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport + 1);
}

async function assertNoRevealAnimations(page) {
  const count = await page.evaluate(
    () =>
      document
        .getAnimations()
        .filter(
          (animation) =>
            typeof animation.animationName === "string" &&
            animation.animationName.startsWith("portfolio-reveal-"),
        ).length,
  );

  expect(count).toBe(0);
}

/* ==================================================
   PROGRESSIVE ENHANCEMENT RESULT VALIDATION
================================================== */

function parseProgressiveResult(stdout, identity) {
  assert.equal(typeof stdout, "string", "Progressive enhancement stdout must be a string.");

  assert.ok(identity?.engine, "Parent browser engine evidence is missing.");

  assert.ok(identity?.version, "Parent browser version evidence is missing.");

  const outputLines = stdout.split(/\r?\n/).map((line) => line.trim());

  const recordLines = outputLines.filter((line) => /^PROGRESSIVE_RESULT(?:\s|$)/.test(line));

  assert.equal(recordLines.length, 1, "Expected exactly one PROGRESSIVE_RESULT record.");

  const prefix = "PROGRESSIVE_RESULT ";

  assert.ok(recordLines[0].startsWith(prefix), "Malformed progressive enhancement result prefix.");

  const json = recordLines[0].slice(prefix.length);

  let record;

  try {
    record = JSON.parse(json);
  } catch (error) {
    throw new Error("Progressive enhancement result contains invalid JSON.", {
      cause: error,
    });
  }

  assert.ok(
    record && typeof record === "object" && !Array.isArray(record),
    "Progressive enhancement result must be an object.",
  );

  const expectedProperties = [
    "engine",
    "version",
    ...Object.keys(PROGRESSIVE_REQUIREMENTS),
    "documentWidth",
  ].sort();

  assert.deepEqual(
    Object.keys(record).sort(),
    expectedProperties,
    "Progressive enhancement result schema mismatch.",
  );

  assert.equal(record.engine, identity.engine, "Progressive enhancement browser engine mismatch.");

  assert.equal(
    record.version,
    identity.version,
    "Progressive enhancement browser version mismatch.",
  );

  for (const [property, expected] of Object.entries(PROGRESSIVE_REQUIREMENTS)) {
    assert.equal(
      record[property],
      expected,
      `Progressive enhancement result mismatch: ${property}`,
    );
  }

  assert.ok(
    Number.isInteger(record.documentWidth),
    "Progressive enhancement document width must be an integer.",
  );

  assert.ok(record.documentWidth > 0, "Progressive enhancement document width is invalid.");

  assert.ok(
    record.documentWidth <= record.viewportWidth + 1,
    "Progressive enhancement horizontal overflow detected.",
  );

  verifyScenarioCounts(
    record.completedSteps,
    record.completedSteps,
    0,
    PROGRESSIVE_REQUIREMENTS.expectedSteps,
  );

  const requiredMarkers = [
    `Actual browser engine: ${identity.engine}`,
    `Actual browser version: ${identity.version}`,
    "JavaScript execution probe: DISABLED",
    "Step inventory: 27/27 PASS",
    "Resource cleanup: PASS",
    "VA-013: PASS",
    "FINAL RESULT: PASS",
  ];

  for (const marker of requiredMarkers) {
    assert.equal(
      outputLines.filter((line) => line === marker).length,
      1,
      `Missing or duplicate progressive enhancement marker: ${marker}`,
    );
  }

  const rejectedMarkers = outputLines.filter((line) =>
    /^(FAILED STEP:|PAGE CRASH|PAGE ERROR:|BLOCKED:|VA-013: FAIL|FINAL RESULT: (FAIL|NOT ACCEPTED))/.test(
      line,
    ),
  );

  assert.deepEqual(rejectedMarkers, [], "Progressive enhancement output contains failure markers.");

  return Object.freeze({
    ...record,
  });
}

/* ==================================================
   ISOLATED PROGRESSIVE ENHANCEMENT EXECUTION
================================================== */

function runProgressiveEnhancement(identity) {
  assert.ok(identity?.engine, "Verified browser identity is unavailable.");

  const engineName = identity.engine;

  const scriptPath = path.join(__dirname, "verify-progressive-enhancement.cjs");

  console.log(`START: Isolated VA-013 | ${engineName}`);

  const startedAt = Date.now();

  const execution = spawnSync(process.execPath, [scriptPath, engineName], {
    cwd: process.cwd(),

    encoding: "utf8",

    timeout: PROGRESSIVE_TIMEOUT,

    maxBuffer: 10 * 1024 * 1024,

    windowsHide: true,

    env: {
      ...process.env,

      PORTFOLIO_TEST_BROWSER: engineName,

      PORTFOLIO_TEST_URL: BASE_URL,
    },
  });

  const stdout = execution.stdout ?? "";

  const stderr = execution.stderr ?? "";

  if (stdout.trim()) {
    console.log(stdout.trim());
  }

  if (stderr.trim()) {
    console.error(stderr.trim());
  }

  if (execution.error) {
    throw execution.error;
  }

  assert.equal(execution.signal, null, "Progressive enhancement child was terminated by a signal.");

  assert.equal(execution.status, 0, "Progressive enhancement child returned a nonzero exit code.");

  assert.ok(
    !/^(FAILED STEP:|PAGE CRASH|PAGE ERROR:|BLOCKED:)/m.test(stderr),
    "Progressive enhancement stderr contains failure evidence.",
  );

  const record = parseProgressiveResult(stdout, identity);

  const integrationResult = Object.freeze({
    ...record,

    exitCode: execution.status,

    durationMs: Date.now() - startedAt,

    integrationStatus: "PASS",
  });

  console.log(`Progressive enhancement schema: PASS`);

  console.log(`Progressive enhancement browser identity: PASS`);

  console.log(
    `Progressive enhancement steps: ${record.completedSteps}/${record.expectedSteps} PASS`,
  );

  console.log("Progressive enhancement content reconciliation: PASS");

  console.log("Progressive enhancement runtime health: PASS");

  console.log("Progressive enhancement cleanup reconciliation: PASS");

  console.log(`PROGRESSIVE_INTEGRATION_RESULT ${JSON.stringify(integrationResult)}`);

  return integrationResult;
}

/* ==================================================
   SCENARIO INVENTORY
================================================== */

function verifyScenarioInventory() {
  const actualIds = results.map((result) => result.id);

  assert.deepEqual(actualIds, EXPECTED_IDS, "Viewport animation scenario inventory mismatch.");

  assert.equal(
    new Set(actualIds).size,
    EXPECTED_SCENARIOS,
    "Duplicate viewport scenario IDs detected.",
  );

  console.log(`Scenario inventory: ${actualIds.length}/${EXPECTED_SCENARIOS} PASS`);
}

/* ==================================================
   MAIN VALIDATION
================================================== */

async function main() {
  console.log("========================================");

  console.log("VIEWPORT ANIMATION VALIDATION");

  console.log("========================================");

  console.log(`Target: ${BASE_URL}`);

  console.log(`Generated: ${new Date().toISOString()}`);

  console.log("");

  await verifyApplication(BASE_URL, TIMEOUT);

  const browser = await launchValidationBrowser();

  try {
    suiteIdentity = verifyBrowserIdentity(browser);

    console.log(`Verified suite browser: ${suiteIdentity.engine}`);

    console.log(`Verified suite browser version: ${suiteIdentity.version}`);

    /* ==============================================
       VA-001
       ACTUAL ANIMATION START AND COMPLETION
    ============================================== */

    await runTest("VA-001", "Actual viewport animation starts and completes", async () => {
      const context = await createContext(browser);

      try {
        const { page, errors } = await preparePage(context);

        await expect(page.locator("html")).toHaveAttribute("data-motion", "full");

        const firstCard = page.locator(CARD_SELECTOR).first();

        await firstCard.scrollIntoViewIfNeeded();

        const firstReveal = page
          .locator('[data-animation-component="stagger-item"]')
          .first()
          .locator(REVEAL_SELECTOR);

        await expect
          .poll(
            async () => {
              const events = await getEvents(page);

              return events.filter(
                (event) => event.type === "animationstart" && event.card === "viewport-reveal",
              ).length;
            },
            {
              timeout: TIMEOUT,
            },
          )
          .toBeGreaterThan(0);

        await expect(firstReveal).toHaveAttribute("data-animation-state", "complete", {
          timeout: TIMEOUT,
        });

        await expect(firstCard).toBeVisible();

        await expect(firstCard).toBeInViewport();

        expect(errors).toEqual([]);
      } finally {
        await context.close();
      }
    });

    /* ==============================================
       VA-002
       STAGGER CONFIGURATION
    ============================================== */

    await runTest("VA-002", "Six cards and configured stagger delays", async () => {
      const context = await createContext(browser);

      try {
        const { page, errors } = await preparePage(context);

        const items = page.locator('[data-animation-component="stagger-item"]');

        await expect(items).toHaveCount(6);

        const delays = await items.evaluateAll((elements) =>
          elements.map((element) => Number(element.dataset.staggerDelay)),
        );

        const expected = [0, 0.08, 0.16, 0.24, 0.32, 0.4];

        expect(delays).toHaveLength(expected.length);

        delays.forEach((delay, index) => {
          expect(delay).toBeCloseTo(expected[index], 5);
        });

        await visitAllCards(page);

        expect(errors).toEqual([]);
      } finally {
        await context.close();
      }
    });

    /* ==============================================
       VA-003
       ANIMATION REPLAY PREVENTION
    ============================================== */

    await runTest("VA-003", "Completed card does not replay after scrolling", async () => {
      const context = await createContext(browser);

      try {
        const { page } = await preparePage(context);

        const card = page.locator(CARD_SELECTOR).first();

        await card.scrollIntoViewIfNeeded();

        const reveal = page
          .locator('[data-animation-component="stagger-item"]')
          .first()
          .locator(REVEAL_SELECTOR);

        await expect(reveal).toHaveAttribute("data-animation-state", "complete", {
          timeout: TIMEOUT,
        });

        const countStarts = async () =>
          (await getEvents(page)).filter(
            (event) => event.type === "animationstart" && event.card === "viewport-reveal",
          ).length;

        const before = await countStarts();

        expect(before).toBe(1);

        await page.evaluate(() =>
          window.scrollTo({
            top: 0,

            behavior: "instant",
          }),
        );

        await expect(card).not.toBeInViewport();

        await card.scrollIntoViewIfNeeded();

        await expect(card).toBeInViewport();

        await page.waitForTimeout(800);

        expect(await countStarts()).toBe(before);

        await expect(reveal).toHaveAttribute("data-animation-state", "complete");
      } finally {
        await context.close();
      }
    });

    /* ==============================================
       VA-004 THROUGH VA-006
       REDUCED AND DISABLED MOTION
    ============================================== */

    const motionScenarios = [
      {
        id: "VA-004",

        name: "System reduced motion",

        preference: "system",

        reducedMotion: "reduce",

        expected: "reduced",
      },

      {
        id: "VA-005",

        name: "Explicit reduced motion",

        preference: "reduced",

        reducedMotion: "no-preference",

        expected: "reduced",
      },

      {
        id: "VA-006",

        name: "Disabled motion",

        preference: "disabled",

        reducedMotion: "no-preference",

        expected: "disabled",
      },
    ];

    for (const scenario of motionScenarios) {
      await runTest(scenario.id, scenario.name, async () => {
        const context = await createContext(browser, scenario);

        try {
          const { page, errors } = await preparePage(context);

          await expect(page.locator("html")).toHaveAttribute("data-motion", scenario.expected);

          await visitAllCards(page);

          await assertNoRevealAnimations(page);

          const starts = (await getEvents(page)).filter((event) => event.type === "animationstart");

          expect(starts).toHaveLength(0);

          await assertNoOverflow(page);

          expect(errors).toEqual([]);
        } finally {
          await context.close();
        }
      });
    }

    /* ==============================================
       VA-007
       DYNAMIC OS MOTION PREFERENCE
    ============================================== */

    await runTest("VA-007", "Dynamic OS reduced-motion change", async () => {
      const context = await createContext(browser);

      try {
        const { page, errors } = await preparePage(context);

        await page.locator(CARD_SELECTOR).first().scrollIntoViewIfNeeded();

        await page.emulateMedia({
          reducedMotion: "reduce",
        });

        await expect(page.locator("html")).toHaveAttribute("data-motion", "reduced");

        await visitAllCards(page);

        await assertNoRevealAnimations(page);

        await page.emulateMedia({
          reducedMotion: "no-preference",
        });

        await expect(page.locator("html")).toHaveAttribute("data-motion", "full");

        await assertNoRevealAnimations(page);

        expect(errors).toEqual([]);
      } finally {
        await context.close();
      }
    });

    /* ==============================================
       VA-008 THROUGH VA-012
       RESPONSIVE VIEWPORT VALIDATION
    ============================================== */

    const widths = [320, 390, 768, 1024, 1440];

    for (const [index, width] of widths.entries()) {
      const id = `VA-${String(index + 8).padStart(3, "0")}`;

      await runTest(id, `Responsive animation content at ${width}px`, async () => {
        const context = await createContext(browser, {
          viewport: {
            width,

            height: 844,
          },
        });

        try {
          const { page, errors } = await preparePage(context);

          await visitAllCards(page);

          await assertNoOverflow(page);

          expect(errors).toEqual([]);

          console.log(`  Viewport ${width}px: PASS`);
        } finally {
          await context.close();
        }
      });
    }

    console.log("Preparing isolated VA-013 execution.");
  } finally {
    await browser.close();
  }

  console.log("Primary browser cleanup: PASS");

  /* ================================================
     VA-013
     ISOLATED PROGRESSIVE ENHANCEMENT
  ================================================ */

  await runTest("VA-013", "JavaScript-disabled content remains accessible", async () => {
    progressiveResult = runProgressiveEnhancement(suiteIdentity);
  });

  /* ================================================
     FINAL ACCEPTANCE
  ================================================ */

  const passed = results.filter((result) => result.passed).length;

  const failed = results.length - passed;

  console.log("");

  console.log("========================================");

  console.log("FINAL VIEWPORT VALIDATION SUMMARY");

  console.log("========================================");

  console.log(`Browser: ${suiteIdentity.engine}`);

  console.log(`Browser version: ${suiteIdentity.version}`);

  console.log(`Expected scenarios: ${EXPECTED_SCENARIOS}`);

  console.log(`Total: ${results.length}`);

  console.log(`Passed: ${passed}`);

  console.log(`Failed: ${failed}`);

  verifyScenarioInventory();

  verifyScenarioCounts(results.length, passed, failed, EXPECTED_SCENARIOS);

  assert.ok(progressiveResult, "Progressive enhancement integration evidence is missing.");

  assert.equal(progressiveResult.integrationStatus, "PASS");

  assert.equal(progressiveResult.engine, suiteIdentity.engine);

  assert.equal(progressiveResult.version, suiteIdentity.version);

  console.log("Progressive enhancement integration: PASS");

  console.log(
    "SUITE_RESULT " +
      JSON.stringify({
        suite: "VIEWPORT",

        engine: suiteIdentity.engine,

        version: suiteIdentity.version,

        total: results.length,

        passed,

        failed,
      }),
  );

  console.log("FINAL RESULT: PASS");

  process.exitCode = 0;
}

/* ==================================================
   EXECUTION ENTRY POINT
================================================== */

if (require.main === module) {
  main().catch((error) => {
    console.error("");

    console.error("VIEWPORT VALIDATION FAILED");

    console.error(error);

    console.error("FINAL RESULT: FAIL");

    process.exitCode = 1;
  });
}

module.exports = {
  parseProgressiveResult,
};
