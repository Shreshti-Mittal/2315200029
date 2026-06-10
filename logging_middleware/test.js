

const { Log } = require("./logger");

let passed = 0;
let failed = 0;

async function assertValid(label, stack, level, pkg) {
  try {
    await Log(stack, level, pkg, `[TEST] ${label}`);
    await Log("backend", "info", "utils", `PASS: ${label}`);
    passed++;
  } catch (e) {
    await Log("backend", "error", "utils", `FAIL (unexpected throw): ${label} — ${e.message}`);
    failed++;
  }
}

async function assertInvalid(label, stack, level, pkg) {
  try {
    await Log(stack, level, pkg, `[TEST] ${label}`);
    await Log("backend", "error", "utils", `FAIL (should have thrown): ${label}`);
    failed++;
  } catch (e) {
    await Log("backend", "info", "utils", `PASS (correctly rejected): ${label} — ${e.message}`);
    passed++;
  }
}

async function runTests() {
  await Log("backend", "info", "config", "=== Logging Middleware Validation Tests Starting ===");

 
  await assertValid("backend+debug+handler",    "backend",  "debug", "handler");
  await assertValid("backend+info+service",     "backend",  "info",  "service");
  await assertValid("backend+warn+repository",  "backend",  "warn",  "repository");
  await assertValid("backend+error+route",      "backend",  "error", "route");
  await assertValid("backend+fatal+auth",       "backend",  "fatal", "auth");
  await assertValid("backend+info+config",      "backend",  "info",  "config");
  await assertValid("backend+info+middleware",  "backend",  "info",  "middleware");
  await assertValid("backend+debug+utils",      "backend",  "debug", "utils");
  await assertValid("frontend+info+component",  "frontend", "info",  "component");
  await assertValid("frontend+warn+page",       "frontend", "warn",  "page");
  await assertValid("frontend+debug+hook",      "frontend", "debug", "hook");
  await assertValid("frontend+info+auth",       "frontend", "info",  "auth");
  await assertValid("frontend+info+api",        "frontend", "info",  "api");
  await assertValid("frontend+debug+state",     "frontend", "debug", "state");

  await assertInvalid("invalid stack 'devops'",                    "devops",   "info",  "handler");
  await assertInvalid("invalid level 'verbose'",                   "backend",  "verbose","handler");
  await assertInvalid("frontend using backend-only pkg 'handler'", "frontend", "info",  "handler");
  await assertInvalid("frontend using backend-only pkg 'route'",   "frontend", "info",  "route");
  await assertInvalid("backend using frontend-only pkg 'page'",    "backend",  "info",  "page");
  await assertInvalid("backend using frontend-only pkg 'state'",   "backend",  "warn",  "state");
  await assertInvalid("backend using frontend-only pkg 'style'",   "backend",  "debug", "style");

  const total = passed + failed;
  const status = failed === 0 ? "info" : "error";
  await Log("backend", status, "config",
    `=== Test Results: ${passed}/${total} passed, ${failed} failed ===`);

  if (failed > 0) process.exit(1);
}

runTests().catch(async (err) => {
  await Log("backend", "fatal", "utils", `Test runner crashed: ${err.message}`);
  process.exit(1);
});