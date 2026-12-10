"use strict";

const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const projectRoot = path.resolve(__dirname, "../..");

function readJson(fileName) {
  const filePath = path.join(projectRoot, fileName);

  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function main() {
  const manifest = readJson("package.json");
  const lockfile = readJson("package-lock.json");

  if (!lockfile.packages || !lockfile.packages[""]) {
    throw new Error("Invalid package-lock.json structure.");
  }

  const rootPackage = lockfile.packages[""];

  if (
    lockfile.name !== manifest.name ||
    lockfile.version !== manifest.version ||
    rootPackage.name !== manifest.name ||
    rootPackage.version !== manifest.version
  ) {
    throw new Error("Package identity mismatch.");
  }

  const dependencies = {
    ...manifest.dependencies,
    ...manifest.devDependencies,
  };

  const lockedDependencies = {
    ...rootPackage.dependencies,
    ...rootPackage.devDependencies,
  };

  let passed = 0;
  let failed = 0;

  console.log("========================================");
  console.log("PORTFOLIO DEPENDENCY VERIFICATION");
  console.log("========================================");

  console.log(`Project: ${manifest.name}`);
  console.log(`Version: ${manifest.version}`);
  console.log(`Node.js: ${process.version}`);
  console.log(`Lockfile version: ${lockfile.lockfileVersion}`);

  console.log("\nDIRECT DEPENDENCIES\n");

  for (const [name, expected] of Object.entries(dependencies)) {
    const entry = lockfile.packages[`node_modules/${name}`];
    const actual = entry?.version;

    if (
      actual === expected &&
      lockedDependencies[name] === expected
    ) {
      passed++;

      console.log(`PASS: ${name} | ${actual}`);
    } else {
      failed++;

      console.log(
        `FAIL: ${name} | Expected: ${expected} | Actual: ${actual ?? "MISSING"}`
      );
    }
  }

  const packages = Object.entries(lockfile.packages).filter(
    ([name]) => name !== ""
  );

  const deprecatedPackages = packages.filter(
    ([, entry]) => Boolean(entry.deprecated)
  );

  console.log("\nDEPRECATED PACKAGES\n");

  if (deprecatedPackages.length === 0) {
    console.log("No deprecated packages recorded.");
  }

  for (const [name, entry] of deprecatedPackages) {
    console.log(`${name} | ${entry.version}`);
    console.log(`Reason: ${entry.deprecated}`);
  }

  const lockfilePath = path.join(
    projectRoot,
    "package-lock.json"
  );

  const hash = crypto
    .createHash("sha256")
    .update(fs.readFileSync(lockfilePath))
    .digest("hex");

  console.log("\n========================================");
  console.log("VERIFICATION SUMMARY");
  console.log("========================================");

  console.log(`Total direct dependencies: ${passed + failed}`);
  console.log(`Passed: ${passed}`);
  console.log(`Failed: ${failed}`);
  console.log(`Resolved package entries: ${packages.length}`);
  console.log(`Deprecated packages: ${deprecatedPackages.length}`);
  console.log(`Lockfile SHA256: ${hash}`);

  const success = failed === 0 && passed === 28;

  console.log(
    `FINAL RESULT: ${success ? "PASS" : "FAIL"}`
  );

  process.exitCode = success ? 0 : 1;
}

try {
  main();
} catch (error) {
  console.error("VERIFICATION FAILED:", error.message);
  process.exitCode = 1;
}
