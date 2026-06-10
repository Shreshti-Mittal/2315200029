
const { Log } = require("./logger");

async function simulateAppStartup() {
  await Log("backend", "info",  "config", "Loading environment variables from .env");
  await Log("backend", "debug", "config", "NODE_ENV=production, PORT=3000, DB_POOL_SIZE=10");
  await Log("backend", "info",  "config", "Configuration loaded successfully");
}

async function simulateDBConnection(success = true) {
  await Log("backend", "info", "repository", "Attempting to connect to PostgreSQL database");
  if (success) {
    await Log("backend", "info",  "repository", "PostgreSQL connection established — pool size: 10");
  } else {
    await Log("backend", "fatal","repository", "Critical database connection failure — check DB_HOST and credentials");
  }
}

async function simulateRoute() {
  await Log("backend", "info",  "route", "POST /notifications route registered");
  await Log("backend", "info",  "route", "GET /students/:id/notifications route registered");
  await Log("backend", "debug", "route", "Incoming POST /notifications — passing to handler");
}

async function simulateAuth(tokenValid = true) {
  await Log("backend", "debug", "auth", "Extracting Bearer token from Authorization header");
  if (tokenValid) {
    await Log("backend", "info", "auth", "JWT verified successfully for studentId: 1042");
  } else {
    await Log("backend", "warn",  "auth", "JWT verification failed — token expired or tampered");
    await Log("backend", "error", "auth", "Unauthorized request blocked: invalid token on POST /notifications");
  }
}

async function simulateHandler(valid = true) {
  await Log("backend", "debug", "handler", "Parsing request body for POST /notifications");
  if (!valid) {
    await Log("backend", "error", "handler",
      "Received string for 'isRead' field, expected boolean — request rejected with 400");
    return;
  }
  await Log("backend", "info",  "handler", "Request body validated: type=Placement, targetAudience=all");
  await Log("backend", "debug", "handler", "Delegating to NotificationService.create()");
}

async function simulateService() {
  await Log("backend", "info",  "service", "NotificationService.create() called with type=Placement");
  await Log("backend", "debug", "service", "Enqueuing fanout job for 50,000 students");
  await Log("backend", "info",  "service", "Fanout job enqueued successfully — jobId: job_abc123");
  await Log("backend", "warn",  "service", "Email delivery rate limited — 200 requests deferred to retry queue");
}

async function simulateRepository() {
  await Log("backend", "debug", "repository", "Executing INSERT into notifications table");
  await Log("backend", "info",  "repository", "Notification row created — id: d146095a-0d86-4a34");
  await Log("backend", "debug", "repository", "Batch inserting 50,000 rows into student_notifications (chunk: 1000)");
  await Log("backend", "info",  "repository", "Batch insert complete — 50,000 student_notification rows created");
}

async function simulateMiddleware() {
  await Log("backend", "info",  "middleware", "httpLogger attached — logging all incoming requests");
  await Log("backend", "debug", "middleware", "Rate limiter active: 100 req/min per IP");
  await Log("backend", "warn",  "middleware", "Rate limit approaching for IP 192.168.1.10 — 95/100 requests used");
}

async function simulateUtils() {
  await Log("backend", "debug", "utils", "sanitizeInput() called on message field — no injection patterns found");
  await Log("backend", "debug", "utils", "generateJobId() returned job_abc123");
}

async function simulateValidationError() {
  try {
    await Log("frontend", "error", "handler", "This should fail — handler is backend-only");
  } catch (e) {
    await Log("backend", "warn", "utils",
      `Caught expected validation error: ${e.message}`);
  }
}

async function main() {
  await Log("backend", "info", "config", "=== Logging Middleware Demo Starting ===");

  await simulateAppStartup();
  await simulateDBConnection(true);
  await simulateRoute();
  await simulateAuth(true);
  await simulateHandler(true);
  await simulateService();
  await simulateRepository();
  await simulateMiddleware();
  await simulateUtils();

  await Log("backend", "info", "config", "--- Simulating failure scenarios ---");
  await simulateAuth(false);
  await simulateHandler(false);
  await simulateDBConnection(false);
  await simulateValidationError();

  await Log("backend", "info", "config", "=== Logging Middleware Demo Complete ===");
}

main().catch(async (err) => {
  await Log("backend", "fatal", "utils", `Demo crashed unexpectedly: ${err.message}`);
  process.exit(1);
});