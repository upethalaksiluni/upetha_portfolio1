const { chromium, expect } = require("@playwright/test");
const { spawnSync } = require("node:child_process");
const path = require("node:path");

const BASE_URL = "http://localhost:3000";

const TIMEOUT = 8000;

const REVEAL_SELECTOR = ".viewport-reveal";

const CARD_SELECTOR = "[data-animation-preview-card]";

const results = [];

async function runTest(id, name, callback) {
  try {
    await callback();

    results.push({
      id,
      name,
      passed: true,
    });

    console.log(`PASS: ${id} | ${name}`);
  } catch (error) {
    results.push({
      id,
      name,
      passed: false,
    });

    console.error(`FAIL: ${id} | ${name}`);

    console.error(error);
  }
}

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

async function preparePage(context) {
  const page = await context.newPage();

  const errors = [];

  page.on("pageerror", (error) => {
    errors.push(error.message);
  });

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

  expect(response?.status()).toBe(200);

  await expect(page.locator('.animation-preference-control[data-hydrated="true"]')).toBeVisible({
    timeout: TIMEOUT,
  });

  return {
    page,
    errors,
  };
}

async function getEvents(page) {
  return page.evaluate(() => window.__portfolioAnimationEvents);
}

async function visitAllCards(page) {
  const cards = page.locator(CARD_SELECTOR);

  await expect(cards).toHaveCount(6);

  for (const card of await cards.all()) {
    await card.scrollIntoViewIfNeeded();

    await expect(card).toBeVisible();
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

async function main() {
  console.log("========================================");

  console.log("VIEWPORT ANIMATION VALIDATION");

  console.log("========================================");

  console.log(`Generated: ${new Date().toISOString()}`);

  console.log(`Target: ${BASE_URL}`);

  const response = await fetch(BASE_URL);

  if (!response.ok) {
    throw new Error(`Application unavailable: HTTP ${response.status}`);
  }

  const browser = await chromium.launch({
    headless: true,
  });

  try {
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

        expect(errors).toEqual([]);
      } finally {
        await context.close();
      }
    });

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

        delays.forEach((delay, index) => {
          expect(delay).toBeCloseTo(expected[index], 5);
        });

        await visitAllCards(page);

        expect(errors).toEqual([]);
      } finally {
        await context.close();
      }
    });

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
        } finally {
          await context.close();
        }
      });
    }

    console.log("Preparing isolated VA-013 execution.");
  } finally {
    await browser.close();
  }

  await runTest("VA-013", "JavaScript-disabled content remains accessible", async () => {
    const engineName = browser.browserType().name();

    const scriptPath = path.join(__dirname, "verify-progressive-enhancement.cjs");

    console.log(`START: Isolated VA-013 | ${engineName}`);

    const execution = spawnSync(process.execPath, [scriptPath, engineName], {
      cwd: process.cwd(),
      encoding: "utf8",
      timeout: 150000,
      maxBuffer: 10 * 1024 * 1024,
      windowsHide: true,
    });

    if (execution.stdout) {
      console.log(execution.stdout.trim());
    }

    if (execution.stderr) {
      console.error(execution.stderr.trim());
    }

    if (execution.error) {
      throw execution.error;
    }

    expect(execution.signal).toBeNull();
    expect(execution.status).toBe(0);

    expect(execution.stdout).toContain(`Actual browser engine: ${engineName}`);

    expect(execution.stdout).toContain("VA-013: PASS");

    expect(execution.stdout).toContain("FINAL RESULT: PASS");
  });

  const passed = results.filter((result) => result.passed).length;

  const failed = results.length - passed;

  console.log("");

  console.log("========================================");

  console.log("FINAL VIEWPORT VALIDATION SUMMARY");

  console.log("========================================");

  console.log(`Total tests: ${results.length}`);

  console.log(`Passed: ${passed}`);

  console.log(`Failed: ${failed}`);

  console.log(`FINAL RESULT: ${failed === 0 ? "PASS" : "FAIL"}`);

  if (failed > 0) {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error);

  process.exitCode = 1;
});
