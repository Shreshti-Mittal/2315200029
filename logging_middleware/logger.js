

const axios = require("axios");

const LOG_API_URL = "http://4.224.186.213/evaluation-service/logs";


const VALID_STACKS = ["backend", "frontend"];

const VALID_LEVELS = ["debug", "info", "warn", "error", "fatal"];

const BACKEND_PACKAGES = ["handler", "repository", "route", "service"];
const SHARED_PACKAGES  = ["auth", "config", "middleware", "utils"];
const FRONTEND_PACKAGES = ["api", "component", "hook", "page", "state", "style"];



function validate(stack, level, pkg) {
  if (!VALID_STACKS.includes(stack)) {
    throw new Error(`Invalid stack "${stack}". Must be one of: ${VALID_STACKS.join(", ")}`);
  }
  if (!VALID_LEVELS.includes(level)) {
    throw new Error(`Invalid level "${level}". Must be one of: ${VALID_LEVELS.join(", ")}`);
  }

  const allowedPackages =
    stack === "backend"
      ? [...BACKEND_PACKAGES, ...SHARED_PACKAGES]
      : [...FRONTEND_PACKAGES, ...SHARED_PACKAGES];

  if (!allowedPackages.includes(pkg)) {
    throw new Error(
      `Invalid package "${pkg}" for stack "${stack}". Allowed: ${allowedPackages.join(", ")}`
    );
  }
}

// ─── Core Log function ────────────────────────────────────────────────────────

/**
 * Log(stack, level, pkg, message)
 *
 * @param {string} stack   
 * @param {string} level   
 * @param {string} pkg     
 * @param {string} message 
 * @returns {Promise<{ logID: string, message: string }>}
 */
async function Log(stack, level, pkg, message) {

  try {
    validate(stack, level, pkg);
  } catch (validationErr) {
  
    console.error(`[LogMiddleware] Validation failed: ${validationErr.message}`);
    throw validationErr;
  }

  const timestamp = new Date().toISOString();
  const consoleLine = `[${timestamp}] [${stack.toUpperCase()}] [${level.toUpperCase()}] [${pkg}] ${message}`;

  switch (level) {
    case "debug": console.debug(consoleLine); break;
    case "info":  console.info(consoleLine);  break;
    case "warn":  console.warn(consoleLine);  break;
    case "error": console.error(consoleLine); break;
    case "fatal": console.error(consoleLine); break;
    default:      console.log(consoleLine);
  }


  const MAX_MSG = 48;
  const serverMessage = message.length > MAX_MSG
    ? message.slice(0, MAX_MSG)
    : message;

  const token = process.env.API_TOKEN || "";

  try {
    const response = await axios.post(
      LOG_API_URL,
      { stack, level, package: pkg, message: serverMessage },
      {
        headers: {
          "Content-Type": "application/json",
          ...(token && { Authorization: `Bearer ${token}` }),
        },
      }
    );

    return response.data; 
  } catch (err) {
   
    const status = err.response?.status;
    const detail = err.response?.data || err.message;
    console.error(
      `[LogMiddleware] Failed to post log to server (HTTP ${status}):`,
      detail
    );
   
    return { logID: null, message: "log server unreachable" };
  }
}

module.exports = { Log };