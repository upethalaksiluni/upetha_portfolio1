const { chromium } = require("@playwright/test");
const fs = require("node:fs");
const path = require("node:path");

const BASE_URL = process.env.PORTFOLIO_BASE_URL || "http://localhost:3000";

const OUTPUT_DIRECTORY = path.resolve("docs/reports/visual/batch-23-4");

const THEME_STORAGE_KEY = "upetha-portfolio-theme";

const SIDEBAR_STORAGE_KEY = "upetha-portfolio-sidebar";

const TIMEOUT = 8000;

const scenarios = [
  {
    name: "01-desktop-dark-expanded",
    width: 1440,
    height: 900,
    theme: "dark",
    sidebar: "expanded",
  },
  {
    name: "02-desktop-light-expanded",
    width: 1440,
    height: 900,
    theme: "light",
    sidebar: "expanded",
  },
  {
    name: "03-desktop-dark-collapsed",
    width: 1440,
    height: 900,
    theme: "dark",
    sidebar: "collapsed",
  },
  {
    name: "04-desktop-light-collapsed",
    width: 1440,
    height: 900,
    theme: "light",
    sidebar: "collapsed",
  },
  {
    name: "05-laptop-dark",
    width: 1366,
    height: 768,
    theme: "dark",
    sidebar: "expanded",
  },
  {
    name: "06-large-desktop-dark",
    width: 1920,
    height: 1080,
    theme: "dark",
    sidebar: "expanded",
  },
  {
    name: "07-tablet-dark",
    width: 768,
    height: 1024,
    theme: "dark",
    sidebar: "expanded",
  },
  {
    name: "08-tablet-drawer-open",
    width: 768,
    height: 1024,
    theme: "dark",
    sidebar: "expanded",
    drawer: true,
  },
  {
    name: "09-mobile-dark",
    width: 390,
    height: 844,
    theme: "dark",
    sidebar: "expanded",
  },
  {
    name: "10-mobile-light",
    width: 390,
    height: 844,
    theme: "light",
    sidebar: "expanded",
  },
  {
    name: "11-mobile-dark-drawer",
    width: 390,
    height: 844,
    theme: "dark",
    sidebar: "expanded",
    drawer: true,
  },
  {
    name: "12-mobile-light-drawer",
    width: 390,
    height: 844,
    theme: "light",
    sidebar: "expanded",
    drawer: true,
  },
  {
    name: "13-small-mobile-dark",
    width: 320,
    height: 568,
    theme: "dark",
    sidebar: "expanded",
  },
  {
    name: "14-small-mobile-drawer",
    width: 320,
    height: 568,
    theme: "dark",
    sidebar: "expanded",
    drawer: true,
  },
  {
    name: "15-desktop-dark-full-page",
    width: 1440,
    height: 900,
    theme: "dark",
    sidebar: "expanded",
    fullPage: true,
  },
  {
    name: "16-mobile-light-full-page",
    width: 390,
    height: 844,
    theme: "light",
    sidebar: "expanded",
    fullPage: true,
  },
];

async function captureScenario(browser, scenario) {
  const context = await browser.newContext({
    viewport: {
      width: scenario.width,
      height: scenario.height,
    },
    deviceScaleFactor: 1,
    colorScheme: scenario.theme,
    reducedMotion: "reduce",
  });

  const page = await context.newPage();

  const runtimeErrors = [];

  page.on("pageerror", (error) => {
    runtimeErrors.push(error.message);
  });

  try {
    await page.addInitScript(
      ({ themeKey, sidebarKey, theme, sidebar }) => {
        localStorage.setItem(themeKey, theme);
        localStorage.setItem(sidebarKey, sidebar);
      },
      {
        themeKey: THEME_STORAGE_KEY,
        sidebarKey: SIDEBAR_STORAGE_KEY,
        theme: scenario.theme,
        sidebar: scenario.sidebar,
      },
    );

    const response = await page.goto(BASE_URL, {
      waitUntil: "domcontentloaded",
      timeout: TIMEOUT,
    });

    if (!response || !response.ok()) {
      throw new Error("Application failed to load.");
    }

    await page.locator('.theme-switcher[data-hydrated="true"]').waitFor({
      state: "visible",
      timeout: TIMEOUT,
    });

    await page.waitForFunction(
      (theme) => document.documentElement.dataset.theme === theme,
      scenario.theme,
      { timeout: TIMEOUT },
    );

    if (scenario.width >= 1024) {
      const collapsed = scenario.sidebar === "collapsed";

      await page.locator(`.portfolio-sidebar[data-collapsed="${collapsed}"]`).waitFor({
        state: "visible",
        timeout: TIMEOUT,
      });
    }

    await page.evaluate(async () => {
      await document.fonts.ready;
    });

    if (scenario.drawer) {
      await page
        .getByRole("button", {
          name: "Open navigation menu",
          exact: true,
        })
        .click();

      await page.locator("#portfolio-mobile-navigation[open]").waitFor({
        state: "visible",
        timeout: TIMEOUT,
      });
    }

    const metrics = await page.evaluate(() => {
      const sidebar = document.querySelector(".portfolio-sidebar");

      const header = document.querySelector(".portfolio-header");

      const drawer = document.querySelector("#portfolio-mobile-navigation");

      const drawerNavigation = drawer?.querySelector("nav");

      const sidebarNavigation = document.querySelector(".sidebar-navigation");

      return {
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight,

        documentWidth: document.documentElement.scrollWidth,

        documentHeight: document.documentElement.scrollHeight,

        theme: document.documentElement.dataset.theme,

        sidebarCollapsed: sidebar?.getAttribute("data-collapsed") ?? null,

        sidebarWidth: sidebar?.getBoundingClientRect().width ?? null,

        headerHeight: header?.getBoundingClientRect().height ?? null,

        drawerOpen: drawer?.open ?? false,

        drawerWidth: drawer?.getBoundingClientRect().width ?? null,

        drawerNavigationOverflowY: drawerNavigation
          ? getComputedStyle(drawerNavigation).overflowY
          : null,

        drawerNavigationClientHeight: drawerNavigation?.clientHeight ?? null,

        drawerNavigationScrollHeight: drawerNavigation?.scrollHeight ?? null,

        sidebarNavigationClientHeight: sidebarNavigation?.clientHeight ?? null,

        sidebarNavigationScrollHeight: sidebarNavigation?.scrollHeight ?? null,

        bodyOverflow: document.body.style.overflow,

        horizontalOverflow: document.documentElement.scrollWidth > window.innerWidth,
      };
    });

    const screenshotPath = path.join(OUTPUT_DIRECTORY, `${scenario.name}.png`);

    await page.screenshot({
      path: screenshotPath,
      fullPage: Boolean(scenario.fullPage),
      animations: "disabled",
      caret: "hide",
      timeout: TIMEOUT,
    });

    const result = {
      scenario: scenario.name,
      screenshot: path.basename(screenshotPath),
      status: "CAPTURED",
      metrics,
      runtimeErrors,
    };

    console.log(`CAPTURED: ${scenario.name}`);

    console.log(`  Viewport: ${metrics.viewportWidth}x${metrics.viewportHeight}`);

    console.log(`  Horizontal overflow: ${metrics.horizontalOverflow}`);

    console.log(`  Runtime errors: ${runtimeErrors.length}`);

    return result;
  } catch (error) {
    console.error(`FAILED: ${scenario.name} | ${error.message}`);

    return {
      scenario: scenario.name,
      status: "FAILED",
      error: error.message,
      runtimeErrors,
    };
  } finally {
    await context.close();
  }
}

async function main() {
  fs.mkdirSync(OUTPUT_DIRECTORY, {
    recursive: true,
  });

  console.log("");
  console.log("========================================");
  console.log("PORTFOLIO SHELL VISUAL AUDIT");
  console.log("========================================");
  console.log(`Generated: ${new Date().toISOString()}`);
  console.log(`Target: ${BASE_URL}`);
  console.log(`Scenarios: ${scenarios.length}`);
  console.log("");

  const browser = await chromium.launch({
    headless: true,
  });

  const results = [];

  try {
    for (const scenario of scenarios) {
      const result = await captureScenario(browser, scenario);

      results.push(result);
    }
  } finally {
    await browser.close();
  }

  const captured = results.filter((result) => result.status === "CAPTURED").length;

  const failed = results.length - captured;

  const runtimeErrorCount = results.reduce(
    (total, result) => total + result.runtimeErrors.length,
    0,
  );

  const overflowCount = results.filter((result) => result.metrics?.horizontalOverflow).length;

  const report = {
    generatedAt: new Date().toISOString(),
    target: BASE_URL,
    totalScenarios: scenarios.length,
    captured,
    failed,
    runtimeErrorCount,
    overflowCount,
    results,
  };

  const reportPath = path.join(OUTPUT_DIRECTORY, "visual-audit.json");

  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2), "utf8");

  console.log("");
  console.log("========================================");
  console.log("VISUAL AUDIT SUMMARY");
  console.log("========================================");

  console.log(`Total scenarios: ${scenarios.length}`);
  console.log(`Captured: ${captured}`);
  console.log(`Failed: ${failed}`);
  console.log(`Runtime errors: ${runtimeErrorCount}`);
  console.log(`Overflow scenarios: ${overflowCount}`);
  console.log(`Report: ${reportPath}`);

  const passed = failed === 0 && runtimeErrorCount === 0 && overflowCount === 0;

  console.log(`FINAL RESULT: ${passed ? "PASS" : "REVIEW REQUIRED"}`);

  process.exitCode = passed ? 0 : 1;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
