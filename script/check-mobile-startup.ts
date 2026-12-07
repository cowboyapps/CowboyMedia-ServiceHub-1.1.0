// Opt-in only: never invoked by prebuild, application startup or deployment.
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { measureClientBundle } from "./measure-client-bundle";
import { checkStartupBudget, type StartupReport, type StartupBudgets } from "./mobile-startup-budget";

const root = fileURLToPath(new URL("../", import.meta.url));
export function runStartupProcess(script: string, args: string[]) {
  const child = spawnSync(process.execPath, [script, ...args], {
    // Vite preserves an explicit NODE_ENV=test even for `vite build`, causing
    // development React to be bundled. Pin production independently of parent
    // test/CI environment. This command never imports the application server.
    cwd: root, stdio: "inherit", env: { ...process.env, NODE_ENV: "production" }, timeout: 240_000,
  });
  if (child.error) throw child.error;
  if (child.status !== 0) throw new Error(`${script} failed (${child.status ?? child.signal})`);
}
export function checkMobileStartup() {
  const output = resolve(root, "generated-artifacts/mobile-startup");
  const directory = resolve(output, "client");
  mkdirSync(output, { recursive: true });
  for (const name of ["graph.json", "network.json", "budget.json"]) rmSync(resolve(output, name), { force: true });
  const budgets: StartupBudgets = JSON.parse(readFileSync(new URL("./mobile-startup-budgets.json", import.meta.url), "utf8"));
  // Run the client builder directly: npm build starts unrelated release/DB gates.
  runStartupProcess(resolve(root, "node_modules/vite/bin/vite.js"), ["build", "--outDir", directory, "--manifest"]);
  const graph = measureClientBundle(directory);
  writeFileSync(resolve(output, "graph.json"), JSON.stringify(graph, null, 2) + "\n");
  runStartupProcess(resolve(root, "script/measure-mobile-startup.mjs"),
    [directory, resolve(output, "network.json"), String(budgets.coldTrials), "--cold-only"]);
  const report: StartupReport = JSON.parse(readFileSync(resolve(output, "network.json"), "utf8"));
  const result = checkStartupBudget(graph, report, budgets);
  writeFileSync(resolve(output, "budget.json"), JSON.stringify(result, null, 2) + "\n");
  for (const check of result.checks) {
    console.log(`${check.passed ? "PASS" : "FAIL"} ${check.metric}: ${check.actual} B / ${check.limit} B`);
  }
  if (!result.passed) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    checkMobileStartup();
  } catch (error) {
    console.error("Startup budget could not pass:", error);
    process.exitCode = 1;
  }
}
