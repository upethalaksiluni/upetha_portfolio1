"use strict";

const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const { spawnSync } = require("node:child_process");

const SUPPORTED_BROWSERS = new Set(["chromium", "firefox", "webkit"]);

const SUPPORTED_SCENARIOS = new Set(["AC-018", "AC-019", "SH-025", "SH-026", "SH-027"]);

const EXECUTION_TIMEOUT = 150000;
const MAX_OUTPUT_BUFFER = 10 * 1024 * 1024;

const VALIDATOR_PATH = path.join(__dirname, "verify-isolated-accessibility.cjs");

function normalizeOutput(output) {
  return String(output || "").replace(/\r\n/g, "\n");
}

function readNumericResult(output, label) {
  const expression = new RegExp(`^${label}:\\s*(\\d+)\\s*$`, "m");

  const match = output.match(expression);

  assert.ok(match, `Accessibility result is missing: ${label}`);

  const value = Number(match[1]);

  assert.ok(Number.isSafeInteger(value) && value >= 0, `Invalid accessibility result: ${label}`);

  return value;
}

function requireOutputLine(output, expectedLine) {
  const lines = output.split("\n").map((line) => line.trim());

  assert.ok(
    lines.includes(expectedLine),
    `Required accessibility evidence missing: ${expectedLine}`,
  );
}

function validateArguments(browserName, scenarioId) {
  assert.ok(SUPPORTED_BROWSERS.has(browserName), `Unsupported browser engine: ${browserName}`);

  assert.ok(
    SUPPORTED_SCENARIOS.has(scenarioId),
    `Unsupported accessibility scenario: ${scenarioId}`,
  );

  assert.ok(fs.existsSync(VALIDATOR_PATH), `Accessibility validator not found: ${VALIDATOR_PATH}`);
}

function runIsolatedAccessibility(browserName, scenarioId) {
  validateArguments(browserName, scenarioId);

  const startedAt = Date.now();

  console.log("");
  console.log("========================================");
  console.log("ISOLATED ACCESSIBILITY EXECUTION");
  console.log("========================================");
  console.log(`Requested browser: ${browserName}`);
  console.log(`Requested scenario: ${scenarioId}`);
  console.log("Execution mode: standard");
  console.log(`Execution timeout: ${EXECUTION_TIMEOUT}ms`);

  const execution = spawnSync(
    process.execPath,
    [VALIDATOR_PATH, browserName, scenarioId, "standard"],
    {
      cwd: process.cwd(),
      encoding: "utf8",
      timeout: EXECUTION_TIMEOUT,
      maxBuffer: MAX_OUTPUT_BUFFER,
      windowsHide: true,
      env: {
        ...process.env,
      },
    },
  );

  const stdout = normalizeOutput(execution.stdout);
  const stderr = normalizeOutput(execution.stderr);

  if (stdout.trim()) {
    console.log(stdout.trim());
  }

  if (stderr.trim()) {
    console.error(stderr.trim());
  }

  if (execution.error) {
    throw new Error(
      `Accessibility execution failed for ${browserName}/${scenarioId}: ${execution.error.message}`,
      {
        cause: execution.error,
      },
    );
  }

  assert.equal(
    execution.signal,
    null,
    `Accessibility process terminated by signal: ${execution.signal}`,
  );

  assert.equal(execution.status, 0, `Accessibility process returned exit code ${execution.status}`);

  requireOutputLine(stdout, `Actual browser engine: ${browserName}`);

  requireOutputLine(stdout, `${scenarioId}: PASS`);

  requireOutputLine(stdout, "FINAL RESULT: PASS");

  const violations = readNumericResult(stdout, "Violations");

  const manualReviewCandidates = readNumericResult(stdout, "Manual review candidates");

  assert.equal(violations, 0, `Accessibility violations detected in ${scenarioId}`);

  const result = Object.freeze({
    browser: browserName,
    scenario: scenarioId,
    status: "PASS",
    violations,
    manualReviewCandidates,
    exitCode: execution.status,
    durationMs: Date.now() - startedAt,
  });

  console.log("");
  console.log("========================================");
  console.log("ACCESSIBILITY BRIDGE RESULT");
  console.log("========================================");
  console.log(JSON.stringify(result, null, 2));

  if (manualReviewCandidates > 0) {
    console.warn(
      `Manual accessibility review required for ${scenarioId}: ${manualReviewCandidates} candidate(s).`,
    );
  }

  return result;
}

module.exports = {
  runIsolatedAccessibility,
};
