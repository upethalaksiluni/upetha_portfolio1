const assert = require("node:assert/strict");
const { chromium, expect } = require("@playwright/test");

const BASE_URL = process.env.PORTFOLIO_BASE_URL || "http://localhost:3000";

const TIMEOUT = 8000;

const VIEWPORTS = [
  { width: 320, height: 568 },
  { width: 375, height: 667 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
  { width: 768, height: 1024 },
];

const THEMES = ["dark", "light"];

async function verifyDrawer(browser, viewport, theme) {
  const context = await browser.newContext({
    viewport,
    colorScheme: theme,
    reducedMotion: "reduce",
    deviceScaleFactor: 1,
  });

  const page = await context.newPage();

  const runtimeErrors = [];

  page.on("pageerror", (error) => {
    runtimeErrors.push(error.message);
  });

  const label = `${viewport.width}x${viewport.height} | ${theme}`;

  try {
    await page.addInitScript((selectedTheme) => {
      localStorage.setItem("upetha-portfolio-theme", selectedTheme);
    }, theme);

    const response = await page.goto(BASE_URL, {
      waitUntil: "domcontentloaded",
      timeout: TIMEOUT,
    });

    assert.ok(response && response.ok(), "Application failed to load.");

    await page.locator('.theme-switcher[data-hydrated="true"]').waitFor({
      state: "visible",
      timeout: TIMEOUT,
    });

    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);

    await expect(page.locator(".header-breadcrumbs")).toHaveCount(0);

    const openButton = page.getByRole("button", {
      name: "Open navigation menu",
      exact: true,
    });

    await openButton.click();

    const drawer = page.locator("#portfolio-mobile-navigation[open]");

    await expect(drawer).toBeVisible();

    const navigation = drawer.locator(".mobile-navigation-links");

    const footer = drawer.locator(".mobile-navigation-footer");

    const closeButton = drawer.getByRole("button", {
      name: "Close navigation menu",
      exact: true,
    });

    await expect(navigation).toBeVisible();

    await expect(closeButton).toBeInViewport({
      ratio: 1,
    });

    await expect(footer).toBeInViewport({
      ratio: 1,
    });

    const initialMetrics = await navigation.evaluate((element) => {
      const style = getComputedStyle(element);

      return {
        overflowY: style.overflowY,
        clientHeight: element.clientHeight,
        scrollHeight: element.scrollHeight,
        scrollTop: element.scrollTop,
      };
    });

    assert.ok(
      ["auto", "scroll"].includes(initialMetrics.overflowY),
      "Drawer navigation is not independently scrollable.",
    );

    assert.ok(initialMetrics.clientHeight > 0, "Drawer navigation has no usable height.");

    const lastNavigationItem = navigation.locator(".navigation-item").last();

    await expect(lastNavigationItem).toHaveCount(1);

    const requiresScrolling = initialMetrics.scrollHeight > initialMetrics.clientHeight + 1;

    if (requiresScrolling) {
      await navigation.hover();

      await page.mouse.wheel(0, initialMetrics.scrollHeight);

      await expect
        .poll(async () => navigation.evaluate((element) => element.scrollTop), { timeout: TIMEOUT })
        .toBeGreaterThan(0);
    }

    await expect
      .poll(
        async () =>
          lastNavigationItem.evaluate((element) => {
            const container = element.closest(".mobile-navigation-links");

            if (!container) {
              return false;
            }

            const itemBounds = element.getBoundingClientRect();

            const containerBounds = container.getBoundingClientRect();

            return (
              itemBounds.top >= containerBounds.top - 1 &&
              itemBounds.bottom <= containerBounds.bottom + 1
            );
          }),
        { timeout: TIMEOUT },
      )
      .toBe(true);

    await expect(lastNavigationItem).toBeInViewport({
      ratio: 0.95,
    });

    await expect(closeButton).toBeInViewport({
      ratio: 1,
    });

    await expect(footer).toBeInViewport({
      ratio: 1,
    });

    const finalMetrics = await navigation.evaluate((element) => ({
      scrollTop: element.scrollTop,
      clientHeight: element.clientHeight,
      scrollHeight: element.scrollHeight,
    }));

    const bodyOverflow = await page.evaluate(() => document.body.style.overflow);

    assert.equal(bodyOverflow, "hidden", "Background scroll lock was lost.");

    await closeButton.click();

    await expect(drawer).toHaveCount(0);

    await expect(openButton).toBeFocused();

    const restoredOverflow = await page.evaluate(() => ({
      body: document.body.style.overflow,
      root: document.documentElement.style.overflow,
    }));

    assert.notEqual(restoredOverflow.body, "hidden", "Body scroll lock was not restored.");

    assert.notEqual(restoredOverflow.root, "hidden", "Root scroll lock was not restored.");

    assert.equal(runtimeErrors.length, 0, `Runtime errors: ${runtimeErrors.join("; ")}`);

    console.log(`PASS: ${label}`);

    console.log(`  Navigation height: ${finalMetrics.clientHeight}px`);

    console.log(`  Content height: ${finalMetrics.scrollHeight}px`);

    console.log(`  Scroll position: ${finalMetrics.scrollTop}px`);

    console.log(`  Requires scrolling: ${requiresScrolling}`);

    console.log("  Last navigation item reachable: true");

    console.log("  Header and footer remain visible: true");

    return true;
  } catch (error) {
    console.error(`FAIL: ${label}`);
    console.error(error.message);

    return false;
  } finally {
    await context.close();
  }
}

async function main() {
  console.log("");
  console.log("========================================");
  console.log("MOBILE DRAWER SCROLL REGRESSION");
  console.log("========================================");
  console.log(`Generated: ${new Date().toISOString()}`);
  console.log(`Target: ${BASE_URL}`);
  console.log("");

  const browser = await chromium.launch({
    headless: true,
  });

  let passed = 0;
  let failed = 0;

  try {
    for (const viewport of VIEWPORTS) {
      for (const theme of THEMES) {
        const result = await verifyDrawer(browser, viewport, theme);

        if (result) {
          passed += 1;
        } else {
          failed += 1;
        }
      }
    }
  } finally {
    await browser.close();
  }

  console.log("");
  console.log("========================================");
  console.log("FINAL DRAWER REGRESSION SUMMARY");
  console.log("========================================");
  console.log(`Total tests: ${passed + failed}`);
  console.log(`Passed: ${passed}`);
  console.log(`Failed: ${failed}`);
  console.log(`FINAL RESULT: ${failed === 0 ? "PASS" : "FAIL"}`);

  process.exitCode = failed === 0 ? 0 : 1;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
