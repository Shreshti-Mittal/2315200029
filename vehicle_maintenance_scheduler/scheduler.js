
const axios  = require("axios");
const path   = require("path");
const { Log } = require(path.join(__dirname, "../logging_middleware/logger"));

const BASE_URL  = "http://4.224.186.213/evaluation-service";
const getToken  = () => process.env.API_TOKEN || "";



async function fetchDepots() {
  await Log("backend", "info", "service", "Fetching depot list from evaluation API");
  try {
    const res = await axios.get(`${BASE_URL}/depots`, {
      headers: { Authorization: `Bearer ${getToken()}` },
    });
    const depots = res.data.depots;
    await Log("backend", "info", "service",
      `Depot fetch successful — received ${depots.length} depots`);
    depots.forEach(d =>
      Log("backend", "debug", "service",
        `Depot loaded: ID=${d.ID}, MechanicHours=${d.MechanicHours}`)
    );
    return depots;
  } catch (err) {
    const status = err.response?.status ?? "NO_RESPONSE";
    await Log("backend", "fatal", "service",
      `Failed to fetch depots — HTTP ${status}: ${err.message}`);
    throw err;
  }
}

async function fetchVehicles() {
  await Log("backend", "info", "service", "Fetching vehicle task list from evaluation API");
  try {
    const res = await axios.get(`${BASE_URL}/vehicles`, {
      headers: { Authorization: `Bearer ${getToken()}` },
    });
    const vehicles = res.data.vehicles;
    await Log("backend", "info", "service",
      `Vehicle fetch successful — received ${vehicles.length} vehicle tasks`);
    return vehicles;
  } catch (err) {
    const status = err.response?.status ?? "NO_RESPONSE";
    await Log("backend", "fatal", "service",
      `Failed to fetch vehicles — HTTP ${status}: ${err.message}`);
    throw err;
  }
}



async function sanitiseVehicles(vehicles) {
  await Log("backend", "debug", "utils",
    `Sanitising ${vehicles.length} vehicle records — removing malformed TaskIDs`);

  const valid = vehicles.filter(v =>
    v.TaskID && /^[0-9a-f\-]{30,}$/i.test(v.TaskID) &&
    typeof v.Duration === "number" && v.Duration > 0 &&
    typeof v.Impact   === "number" && v.Impact   >= 0
  );

  const dropped = vehicles.length - valid.length;
  if (dropped > 0) {
    await Log("backend", "warn", "utils",
      `Dropped ${dropped} vehicle records with malformed/missing TaskID or invalid fields`);
  } else {
    await Log("backend", "debug", "utils",
      "All vehicle records passed sanitisation checks");
  }
  return valid;
}


async function knapsack(tasks, budget, depotId) {
  const n = tasks.length;

  await Log("backend", "info", "service",
    `Knapsack start — Depot ${depotId}: ${n} tasks, budget=${budget}h`);

  // Build DP table
  const dp = Array.from({ length: n + 1 }, () => new Array(budget + 1).fill(0));

  for (let i = 1; i <= n; i++) {
    const { Duration: dur, Impact: imp } = tasks[i - 1];
    for (let w = 0; w <= budget; w++) {
      dp[i][w] = dp[i - 1][w];
      if (dur <= w) {
        dp[i][w] = Math.max(dp[i][w], dp[i - 1][w - dur] + imp);
      }
    }
  }


  const selected = [];
  let remaining = budget;
  for (let i = n; i >= 1; i--) {
    if (dp[i][remaining] !== dp[i - 1][remaining]) {
      selected.push(tasks[i - 1]);
      remaining -= tasks[i - 1].Duration;
    }
  }

  const maxImpact   = dp[n][budget];
  const usedHours   = selected.reduce((s, t) => s + t.Duration, 0);
  const unusedHours = budget - usedHours;

  await Log("backend", "info", "service",
    `Knapsack complete — Depot ${depotId}: selected ${selected.length} tasks, ` +
    `impact=${maxImpact}, hours used=${usedHours}/${budget}, slack=${unusedHours}h`);

  if (unusedHours > budget * 0.3) {
    await Log("backend", "warn", "service",
      `Depot ${depotId}: more than 30% mechanic-hours unused (${unusedHours}h idle) — ` +
      `consider adding lower-priority tasks to fill capacity`);
  }

  return { maxImpact, selectedTasks: selected, usedHours, unusedHours };
}



async function logDepotResult(depot, result) {
  const { maxImpact, selectedTasks, usedHours, unusedHours } = result;

  await Log("backend", "info", "handler",
    `Depot ${depot.ID} result — tasks selected: ${selectedTasks.length}, ` +
    `total impact: ${maxImpact}, hours used: ${usedHours}/${depot.MechanicHours}`);

  for (const [idx, task] of selectedTasks.entries()) {
    await Log("backend", "debug", "handler",
      `  Depot ${depot.ID} task [${idx + 1}/${selectedTasks.length}]: ` +
      `TaskID=${task.TaskID} | Duration=${task.Duration}h | Impact=${task.Impact}`);
  }

  if (unusedHours === 0) {
    await Log("backend", "info", "handler",
      `Depot ${depot.ID}: budget fully utilised — no idle mechanic-hours`);
  }
}



async function main() {
  await Log("backend", "info", "config",
    "Vehicle Maintenance Scheduler starting up");
  await Log("backend", "debug", "config",
    `Environment: NODE_ENV=${process.env.NODE_ENV || "development"}, ` +
    `API_TOKEN=${getToken() ? "set" : "NOT SET — protected routes may fail"}`);

  if (!getToken()) {
    await Log("backend", "warn", "config",
      "API_TOKEN environment variable is not set — requests to protected routes will likely return 401/403");
  }

 
  let depots, vehicles;
  try {
    [depots, vehicles] = await Promise.all([fetchDepots(), fetchVehicles()]);
  } catch (err) {
    await Log("backend", "fatal", "service",
      `Startup aborted — could not fetch required data: ${err.message}`);
    process.exit(1);
  }


  const validVehicles = await sanitiseVehicles(vehicles);

  if (validVehicles.length === 0) {
    await Log("backend", "fatal", "service",
      "No valid vehicle tasks remain after sanitisation — cannot schedule anything");
    process.exit(1);
  }

  await Log("backend", "info", "service",
    `Scheduling ${validVehicles.length} valid tasks across ${depots.length} depots`);


  let grandTotalImpact = 0;
  let grandTotalHours  = 0;

  for (const depot of depots) {
    await Log("backend", "info", "route",
      `Processing Depot ${depot.ID} — budget: ${depot.MechanicHours} mechanic-hours`);

    const result = await knapsack(validVehicles, depot.MechanicHours, depot.ID);
    await logDepotResult(depot, result);

    grandTotalImpact += result.maxImpact;
    grandTotalHours  += result.usedHours;
  }


  await Log("backend", "info", "service",
    `All depots processed — grand total impact: ${grandTotalImpact}, ` +
    `total mechanic-hours scheduled: ${grandTotalHours}`);

  await Log("backend", "info", "config",
    "Vehicle Maintenance Scheduler finished successfully");
}

main().catch(async (err) => {
  await Log("backend", "fatal", "service",
    `Unhandled error in main(): ${err.message}`);
  process.exit(1);
});