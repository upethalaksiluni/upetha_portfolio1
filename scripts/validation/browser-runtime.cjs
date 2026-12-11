"use strict";

const assert = require("node:assert/strict");
const playwright = require("@playwright/test");

const SUPPORTED_BROWSERS = Object.freeze(["chromium", "firefox", "webkit"]);

const DEFAULT_BROWSER = "chromium";
const DEFAULT_BASE_URL = "http://localhost:3000";
const DEFAULT_TIMEOUT = 15000;

function resolveBrowserName(value = process.env.PORTFOLIO_TEST_BROWSER) {
  const browserName = (value || DEFAULT_BROWSER).trim().toLowerCase();

  if (!SUPPORTED_BROWSERS.includes(browserName)) {
    throw new Error(
      `Unsupported browser engine: ${browserName}. ` +
        `Supported engines: ${SUPPORTED_BROWSERS.join(", ")}`,
    );
  }

  return browserName;
}

function resolveBaseURL(value = process.env.PORTFOLIO_TEST_URL) {
  const url = new URL(value || DEFAULT_BASE_URL);

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error(`Unsupported application protocol: ${url.protocol}`);
  }

  if (url.username || url.password || url.search || url.hash || url.pathname !== "/") {
    throw new Error("PORTFOLIO_TEST_URL must be an HTTP(S) origin.");
  }

  return url.origin;
}

async function verifyApplication(baseURL = resolveBaseURL(), timeout = DEFAULT_TIMEOUT) {
  const response = await fetch(baseURL, {
    signal: AbortSignal.timeout(timeout),
    cache: "no-store",
  });

  assert.equal(response.status, 200, `Application returned HTTP ${response.status}.`);

  const html = await response.text();

  assert.ok(html.includes("Upetha Laksiluni"), "The expected portfolio application was not found.");

  console.log(`PASS: Application available | HTTP ${response.status}`);

  return Object.freeze({
    baseURL,
    status: response.status,
  });
}

function verifyBrowserIdentity(browser, expectedBrowser = resolveBrowserName()) {
  const actualBrowser = browser.browserType().name();

  assert.equal(
    actualBrowser,
    expectedBrowser,
    `Browser engine mismatch: expected ${expectedBrowser}, ` + `received ${actualBrowser}.`,
  );

  return Object.freeze({
    engine: actualBrowser,
    version: browser.version(),
  });
}

async function launchValidationBrowser(options = {}) {
  const browserName = resolveBrowserName();

  const browserType = playwright[browserName];

  assert.ok(browserType, `Playwright browser unavailable: ${browserName}`);

  const browser = await browserType.launch({
    headless: true,
    timeout: DEFAULT_TIMEOUT,
    ...options,
  });

  try {
    const identity = verifyBrowserIdentity(browser, browserName);

    console.log(`Actual browser engine: ${identity.engine}`);

    console.log(`Actual browser version: ${identity.version}`);

    return browser;
  } catch (error) {
    await browser.close();
    throw error;
  }
}

function observePageHealth(page) {
  const runtimeErrors = [];
  const crashes = [];

  page.on("pageerror", (error) => {
    runtimeErrors.push(error.message);
  });

  page.on("crash", () => {
    crashes.push("Browser page crashed.");
  });

  return Object.freeze({
    runtimeErrors,
    crashes,

    assertHealthy() {
      assert.equal(crashes.length, 0, crashes.join("\n"));

      assert.equal(runtimeErrors.length, 0, runtimeErrors.join("\n"));
    },
  });
}

function verifyScenarioCounts(total, passed, failed, expected) {
  for (const count of [total, passed, failed, expected]) {
    assert.ok(Number.isInteger(count) && count >= 0, "Invalid scenario count.");
  }

  assert.equal(total, expected, `Expected ${expected} scenarios, executed ${total}.`);

  assert.equal(passed + failed, total, "Scenario count reconciliation failed.");

  assert.equal(failed, 0, `${failed} validation scenarios failed.`);

  assert.equal(passed, expected, "Not all expected scenarios passed.");
}

module.exports = {
  SUPPORTED_BROWSERS,
  DEFAULT_BROWSER,
  DEFAULT_BASE_URL,
  DEFAULT_TIMEOUT,
  resolveBrowserName,
  resolveBaseURL,
  verifyApplication,
  verifyBrowserIdentity,
  launchValidationBrowser,
  observePageHealth,
  verifyScenarioCounts,
};
