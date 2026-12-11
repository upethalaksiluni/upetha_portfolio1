"use strict";

const path = require("node:path");
const { spawnSync } = require("node:child_process");

const {
  SUPPORTED_BROWSERS,
  resolveBrowserName,
  resolveBaseURL,
  verifyApplication,
  launchValidationBrowser,
  verifyScenarioCounts,
} = require("./browser-runtime.cjs");

const SUITES = Object.freeze([
  {
    id: "VIEWPORT",
    file: "verify-viewport-animations.cjs",
    expected: 13,
  },
  {
    id: "CONTROLS",
    file: "verify-animation-controls.cjs",
    expected: 20,
  },
  {
    id: "SHELL",
    file: "verify-shell.cjs",
    expected: 30,
  },
  {
    id: "THEME",
    file: "verify-theme.cjs",
    expected: 14,
  },
]);

const BASE_URL = resolveBaseURL();

function execute(file, args, engine) {
  const result = spawnSync(process.execPath, [file, ...args], {
    cwd: process.cwd(),

    env: {
      ...process.env,
      PORTFOLIO_TEST_BROWSER: engine,
      PORTFOLIO_TEST_URL: BASE_URL,
    },

    encoding: "utf8",
    timeout: 300000,
    maxBuffer: 10 * 1024 * 1024,
    windowsHide: true,
  });

  if (result.stdout) {
    console.log(result.stdout.trimEnd());
  }

  if (result.stderr) {
    console.error(result.stderr.trimEnd());
  }

  return result;
}

async function preflight() {
  await verifyApplication(BASE_URL);

  const browser = await launchValidationBrowser();

  await browser.close();
}

function runSuite(engine, suite) {
  console.log(`\n===== ${engine.toUpperCase()} | ${suite.id} =====`);

  const result = execute(path.join(__dirname, suite.file), [], engine);

  if (result.error || result.signal) {
    return {
      status: "BLOCKED",
      detail: result.error?.message || result.signal,
      passed: 0,
    };
  }

  try {
    if (result.status !== 0) {
      throw new Error(`Exit status ${result.status}`);
    }

    const records = (result.stdout || "")
      .split(/\r?\n/)
      .filter((line) => line.startsWith("SUITE_RESULT "));

    if (records.length !== 1) {
      throw new Error(`Expected one suite result, received ${records.length}`);
    }

    const record = JSON.parse(records[0].slice("SUITE_RESULT ".length));

    if (
      record.suite !== suite.id ||
      record.engine !== engine ||
      typeof record.version !== "string" ||
      !record.version.trim()
    ) {
      throw new Error("Suite or browser identity mismatch");
    }

    verifyScenarioCounts(record.total, record.passed, record.failed, suite.expected);

    return {
      status: "PASS",
      detail: `${record.passed}/${record.total} tests passed`,
      passed: record.passed,
    };
  } catch (error) {
    return {
      status: "FAIL",
      detail: error.message,
      passed: 0,
    };
  }
}

function main() {
  const [, , mode, requested, suiteId] = process.argv;

  if (mode === "--preflight") {
    if (!requested) {
      throw new Error("A browser engine is required for preflight.");
    }

    process.env.PORTFOLIO_TEST_BROWSER = resolveBrowserName(requested);

    return preflight();
  }

  if (mode && mode !== "--suite") {
    throw new Error(`Unsupported mode: ${mode}`);
  }

  if (mode === "--suite" && (!requested || !suiteId)) {
    throw new Error("Usage: --suite <browser> <suite>");
  }

  const engines = mode ? [resolveBrowserName(requested)] : SUPPORTED_BROWSERS;

  const suites = mode ? SUITES.filter((suite) => suite.id === suiteId) : SUITES;

  if (!suites.length) {
    throw new Error(`Unknown suite: ${suiteId}`);
  }

  const results = [];

  console.log(`Target: ${BASE_URL}`);

  for (const engine of engines) {
    const check = execute(__filename, ["--preflight", engine], engine);

    for (const suite of suites) {
      const preflightPassed = check.status === 0 && !check.error && !check.signal;

      const result = preflightPassed
        ? runSuite(engine, suite)
        : {
            status: "BLOCKED",
            detail: "Browser/application preflight failed",
            passed: 0,
          };

      results.push({
        engine,
        suite: suite.id,
        ...result,
      });
    }
  }

  console.log("\nCROSS-BROWSER REGRESSION SUMMARY");

  for (const result of results) {
    console.log(`${result.status} | ${result.engine} | ${result.suite} | ${result.detail}`);
  }

  const expected = engines.length * suites.length;

  const expectedScenarios = engines.length * suites.reduce((sum, suite) => sum + suite.expected, 0);

  const passed = results.filter((result) => result.status === "PASS").length;

  const failed = results.filter((result) => result.status === "FAIL").length;

  const blocked = results.filter((result) => result.status === "BLOCKED").length;

  const scenarios = results.reduce((sum, result) => sum + result.passed, 0);

  console.log(`Expected suite executions: ${expected}`);

  console.log(`Recorded suite executions: ${results.length}`);

  console.log(`Passed suites: ${passed}`);
  console.log(`Failed suites: ${failed}`);
  console.log(`Blocked suites: ${blocked}`);

  console.log(`Accepted scenarios: ${scenarios}/${expectedScenarios}`);

  const success =
    results.length === expected &&
    passed === expected &&
    failed === 0 &&
    blocked === 0 &&
    scenarios === expectedScenarios;

  console.log(`FINAL RESULT: ${success ? "PASS" : "NOT ACCEPTED"}`);

  process.exitCode = success ? 0 : 1;
}

Promise.resolve()
  .then(main)
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
