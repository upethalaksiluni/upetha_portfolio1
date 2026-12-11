const path = require("node:path");
const { spawnSync } = require("node:child_process");

const BROWSERS = ["chromium", "firefox", "webkit"];

const SUITES = [
  {
    id: "VIEWPORT",
    file: "verify-viewport-animations.cjs",
    expectedTests: 13,
  },
  {
    id: "CONTROLS",
    file: "verify-animation-controls.cjs",
    expectedTests: 20,
  },
  {
    id: "SHELL",
    file: "verify-shell.cjs",
    expectedTests: 30,
  },
  {
    id: "THEME",
    file: "verify-theme.cjs",
    expectedTests: 14,
  },
];

const CHILD_TIMEOUT = 300000;

const results = [];

function printHeading(title) {
  console.log("");
  console.log("=".repeat(60));
  console.log(title);
  console.log("=".repeat(60));
}

function recordResult(browser, suite, status, detail) {
  results.push({
    browser,
    suite,
    status,
    detail,
  });

  console.log(`${status}: ${browser} | ${suite} | ${detail}`);
}

function executeChild(args) {
  return spawnSync(process.execPath, args, {
    cwd: process.cwd(),
    encoding: "utf8",
    timeout: CHILD_TIMEOUT,
    maxBuffer: 10 * 1024 * 1024,
    windowsHide: true,
  });
}

function printChildOutput(result) {
  if (result.stdout) {
    console.log(result.stdout.trimEnd());
  }

  if (result.stderr) {
    console.error(result.stderr.trimEnd());
  }
}

async function preflight(browserName) {
  const { [browserName]: browserType } = require("@playwright/test");

  let browser;

  try {
    browser = await browserType.launch({
      headless: true,
    });

    const context = await browser.newContext();
    const page = await context.newPage();

    const response = await page.goto("http://localhost:3000", {
      waitUntil: "domcontentloaded",
      timeout: 15000,
    });

    if (!response || response.status() !== 200) {
      throw new Error(`Unexpected HTTP status: ${response?.status()}`);
    }

    console.log(`ENGINE: ${browserName} ${browser.version()}`);

    await context.close();
  } finally {
    if (browser) {
      await browser.close();
    }
  }
}

function runBrowserPreflight(browserName) {
  const result = executeChild([__filename, "--preflight", browserName]);

  printChildOutput(result);

  if (result.error) {
    return {
      passed: false,
      detail: result.error.message,
    };
  }

  return {
    passed: result.status === 0,
    detail:
      result.status === 0
        ? "Browser launched and application returned HTTP 200"
        : `Preflight exited with status ${result.status}`,
  };
}

function installBrowserAdapter(browserName) {
  const Module = require("node:module");

  const originalLoad = Module._load;

  Module._load = function (request, parent, isMain) {
    const loaded = originalLoad.call(this, request, parent, isMain);

    if (
      request !== "@playwright/test" &&
      request !== "playwright" &&
      request !== "playwright-core"
    ) {
      return loaded;
    }

    const selectedBrowser = loaded[browserName];

    if (!selectedBrowser) {
      return loaded;
    }

    return new Proxy(loaded, {
      get(target, property, receiver) {
        if (property === "chromium") {
          return selectedBrowser;
        }

        return Reflect.get(target, property, receiver);
      },
    });
  };
}

function runSuiteChild(browserName, suiteId) {
  const suite = SUITES.find((item) => item.id === suiteId);

  if (!suite) {
    throw new Error(`Unknown suite: ${suiteId}`);
  }

  installBrowserAdapter(browserName);

  const suitePath = path.join(__dirname, suite.file);

  console.log(`Requested browser engine: ${browserName}`);

  require(suitePath);
}

function parseTestCounts(output) {
  const totalMatches = [...output.matchAll(/^\s*Total(?: tests)?:\s*(\d+)\s*$/gim)];

  const passedMatches = [...output.matchAll(/^\s*Passed:\s*(\d+)\s*$/gim)];

  const failedMatches = [...output.matchAll(/^\s*Failed:\s*(\d+)\s*$/gim)];

  if (totalMatches.length === 0 || passedMatches.length === 0 || failedMatches.length === 0) {
    return null;
  }

  return {
    total: Number(totalMatches.at(-1)[1]),
    passed: Number(passedMatches.at(-1)[1]),
    failed: Number(failedMatches.at(-1)[1]),
  };
}

function runSuite(browserName, suite) {
  printHeading(`${browserName.toUpperCase()} — ${suite.id}`);

  const result = executeChild([__filename, "--suite", browserName, suite.id]);

  printChildOutput(result);

  if (result.error) {
    recordResult(browserName, suite.id, "BLOCKED", result.error.message);

    return;
  }

  const output = [result.stdout ?? "", result.stderr ?? ""].join("\n");

  const counts = parseTestCounts(output);

  if (result.status !== 0) {
    recordResult(browserName, suite.id, "FAIL", `Process exited with status ${result.status}`);

    return;
  }

  if (!counts) {
    recordResult(browserName, suite.id, "FAIL", "Expected test summary was not found");

    return;
  }

  if (
    counts.total !== suite.expectedTests ||
    counts.passed !== suite.expectedTests ||
    counts.failed !== 0
  ) {
    recordResult(
      browserName,
      suite.id,
      "FAIL",
      `${counts.passed}/${counts.total} passed; ` +
        `${counts.failed} failed; ` +
        `expected ${suite.expectedTests} tests`,
    );

    return;
  }

  recordResult(browserName, suite.id, "PASS", `${counts.passed}/${counts.total} tests passed`);
}

function printSummary() {
  printHeading("CROSS-BROWSER REGRESSION SUMMARY");

  for (const result of results) {
    console.log(
      `${result.status.padEnd(8)} | ` +
        `${result.browser.padEnd(9)} | ` +
        `${result.suite.padEnd(10)} | ` +
        result.detail,
    );
  }

  const passed = results.filter((result) => result.status === "PASS").length;

  const failed = results.filter((result) => result.status === "FAIL").length;

  const blocked = results.filter((result) => result.status === "BLOCKED").length;

  const expected = BROWSERS.length * SUITES.length;

  console.log("");
  console.log(`Expected suite executions: ${expected}`);
  console.log(`Recorded suite executions: ${results.length}`);
  console.log(`Passed suites: ${passed}`);
  console.log(`Failed suites: ${failed}`);
  console.log(`Blocked suites: ${blocked}`);

  const success =
    results.length === expected && passed === expected && failed === 0 && blocked === 0;

  console.log(`FINAL RESULT: ${success ? "PASS" : "NOT ACCEPTED"}`);

  process.exitCode = success ? 0 : 1;
}

function main() {
  printHeading("PORTFOLIO CROSS-BROWSER REGRESSION VALIDATION");

  console.log(`Generated: ${new Date().toISOString()}`);
  console.log("Target: http://localhost:3000");

  for (const browserName of BROWSERS) {
    printHeading(`${browserName.toUpperCase()} PREFLIGHT`);

    const preflightResult = runBrowserPreflight(browserName);

    if (!preflightResult.passed) {
      for (const suite of SUITES) {
        recordResult(browserName, suite.id, "BLOCKED", preflightResult.detail);
      }

      continue;
    }

    console.log(`PASS: ${preflightResult.detail}`);

    for (const suite of SUITES) {
      runSuite(browserName, suite);
    }
  }

  printSummary();
}

const [, , mode, browserName, suiteId] = process.argv;

if (mode && !BROWSERS.includes(browserName)) {
  console.error(`Unsupported browser: ${browserName}`);

  process.exitCode = 1;
} else if (mode === "--preflight") {
  preflight(browserName).catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
} else if (mode === "--suite") {
  runSuiteChild(browserName, suiteId);
} else if (mode) {
  console.error(`Unsupported mode: ${mode}`);
  process.exitCode = 1;
} else {
  main();
}
