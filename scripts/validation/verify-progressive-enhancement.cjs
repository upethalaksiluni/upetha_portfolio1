const { chromium, firefox, webkit, expect } = require("@playwright/test");

const BASE_URL = "http://localhost:3000";

const TIMEOUT = 10000;

const STEP_TIMEOUT = 15000;

const TOTAL_TIMEOUT = 120000;

const CARD_SELECTOR = "[data-animation-preview-card]";

const REVEAL_SELECTOR = ".viewport-reveal";

const ENGINES = {
  chromium,
  firefox,
  webkit,
};

const engineName = process.argv[2] || "firefox";

let browser = null;

let context = null;

let activeStep = "Initialization";

let completedSteps = 0;

let validationPassed = false;

async function withTimeout(operation, timeout, label) {
  let timer;

  try {
    return await Promise.race([
      Promise.resolve().then(operation),

      new Promise((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error(`${label} exceeded ${timeout}ms`));
        }, timeout);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

async function runStep(label, operation) {
  activeStep = label;

  const startedAt = Date.now();

  console.log(`START: ${label}`);

  const result = await withTimeout(operation, STEP_TIMEOUT, label);

  completedSteps += 1;

  console.log(`PASS: ${label} (${Date.now() - startedAt}ms)`);

  return result;
}

async function verifyServer() {
  const response = await fetch(BASE_URL, {
    signal: AbortSignal.timeout(TIMEOUT),
  });

  if (response.status !== 200) {
    throw new Error(`Application unavailable: HTTP ${response.status}`);
  }

  await response.arrayBuffer();

  console.log(`Application response: HTTP ${response.status}`);
}

async function cleanup() {
  let cleanupFailed = false;

  if (context) {
    try {
      await runStep("Close browser context", async () => {
        await context.close();
      });
    } catch (error) {
      cleanupFailed = true;

      console.error(`CLEANUP ERROR: ${error.message}`);
    } finally {
      context = null;
    }
  }

  if (browser) {
    try {
      await runStep("Close browser", async () => {
        await browser.close();
      });
    } catch (error) {
      cleanupFailed = true;

      console.error(`CLEANUP ERROR: ${error.message}`);
    } finally {
      browser = null;
    }
  }

  return !cleanupFailed;
}

async function main() {
  console.log("========================================");

  console.log("PROGRESSIVE ENHANCEMENT VALIDATION");

  console.log("========================================");

  console.log("Scenario: VA-013");

  console.log(`Browser: ${engineName}`);

  console.log(`Target: ${BASE_URL}`);

  console.log(`Generated: ${new Date().toISOString()}`);

  console.log("");

  const browserType = ENGINES[engineName];

  if (!browserType) {
    throw new Error(`Unsupported browser: ${engineName}`);
  }

  try {
    await runStep("Verify production server", verifyServer);

    browser = await runStep("Launch browser", async () =>
      browserType.launch({
        headless: true,
        timeout: TIMEOUT,
      }),
    );

    console.log(`Actual browser engine: ${browser.browserType().name()}`);

    console.log(`Browser version: ${browser.version()}`);

    context = await runStep("Create JavaScript-disabled context", async () =>
      browser.newContext({
        javaScriptEnabled: false,

        reducedMotion: "no-preference",

        viewport: {
          width: 390,
          height: 844,
        },
      }),
    );

    context.setDefaultTimeout(TIMEOUT);

    context.setDefaultNavigationTimeout(TIMEOUT);

    const page = await runStep("Create browser page", async () => context.newPage());

    page.on("crash", () => {
      console.error(`PAGE CRASH during: ${activeStep}`);
    });

    page.on("pageerror", (error) => {
      console.error(`PAGE ERROR: ${error.message}`);
    });

    await runStep("Navigate to portfolio homepage", async () => {
      const response = await page.goto(BASE_URL, {
        waitUntil: "domcontentloaded",

        timeout: TIMEOUT,
      });

      if (!response) {
        throw new Error("Navigation returned no response.");
      }

      expect(response.status()).toBe(200);
    });

    await runStep("Verify primary portfolio heading", async () => {
      await expect(
        page.getByRole("heading", {
          name: "Upetha Laksiluni",

          exact: true,
        }),
      ).toBeVisible({
        timeout: TIMEOUT,
      });
    });

    await runStep("Verify animation framework heading", async () => {
      await expect(
        page.getByRole("heading", {
          name: "Global Animation Framework",

          exact: true,
        }),
      ).toBeVisible({
        timeout: TIMEOUT,
      });
    });

    const cards = page.locator(CARD_SELECTOR);

    await runStep("Verify six preview cards exist", async () => {
      await expect(cards).toHaveCount(6, {
        timeout: TIMEOUT,
      });
    });

    for (let index = 0; index < 6; index += 1) {
      const card = cards.nth(index);

      await runStep(`Verify card ${index + 1} visibility`, async () => {
        await expect(card).toBeVisible({
          timeout: TIMEOUT,
        });
      });

      await runStep(`Scroll to card ${index + 1}`, async () => {
        await card.scrollIntoViewIfNeeded({
          timeout: TIMEOUT,
        });

        await expect(card).toBeInViewport({
          timeout: TIMEOUT,
        });
      });
    }

    await runStep("Verify reveal elements exist", async () => {
      const count = await page.locator(REVEAL_SELECTOR).count();

      console.log(`Reveal elements found: ${count}`);

      expect(count).toBeGreaterThan(0);
    });

    await runStep("Verify reveal content opacity", async () => {
      const opacities = await page.locator(REVEAL_SELECTOR).evaluateAll((elements) =>
        elements.map((element) => ({
          opacity: getComputedStyle(element).opacity,

          visibility: getComputedStyle(element).visibility,

          display: getComputedStyle(element).display,
        })),
      );

      console.log(JSON.stringify(opacities, null, 2));

      expect(
        opacities.every(
          (element) =>
            Number(element.opacity) === 1 &&
            element.visibility === "visible" &&
            element.display !== "none",
        ),
      ).toBe(true);
    });

    await runStep("Verify responsive horizontal overflow", async () => {
      const dimensions = await page.evaluate(() => ({
        viewport: document.documentElement.clientWidth,

        document: document.documentElement.scrollWidth,
      }));

      console.log(`Viewport width: ${dimensions.viewport}`);

      console.log(`Document width: ${dimensions.document}`);

      expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport + 1);
    });

    validationPassed = true;
  } catch (error) {
    console.error("");

    console.error(`FAILED STEP: ${activeStep}`);

    console.error(error);

    validationPassed = false;
  } finally {
    const cleanupPassed = await cleanup();

    validationPassed = validationPassed && cleanupPassed;
  }

  console.log("");

  console.log("========================================");

  console.log("PROGRESSIVE ENHANCEMENT SUMMARY");

  console.log("========================================");

  console.log(`Browser: ${engineName}`);

  console.log(`Completed steps: ${completedSteps}`);

  console.log(`VA-013: ${validationPassed ? "PASS" : "FAIL"}`);

  console.log(`FINAL RESULT: ${validationPassed ? "PASS" : "NOT ACCEPTED"}`);

  process.exitCode = validationPassed ? 0 : 1;
}

const watchdog = setTimeout(() => {
  console.error("");

  console.error(`BLOCKED: Total validation timeout of ${TOTAL_TIMEOUT}ms exceeded.`);

  console.error(`Last active step: ${activeStep}`);

  console.error("FINAL RESULT: NOT ACCEPTED");

  process.exit(2);
}, TOTAL_TIMEOUT);

main()
  .catch((error) => {
    console.error(error);

    process.exitCode = 1;
  })
  .finally(() => {
    clearTimeout(watchdog);
  });
