

const { Log } = require("./logger");

const SLOW_THRESHOLD_MS = 1000;


async function httpLogger(req, res, next) {
  const start = Date.now();
  const { method, originalUrl, ip } = req;


  await Log(
    "backend",
    "info",
    "middleware",
    `Incoming request: ${method} ${originalUrl} from ${ip}`
  );


  res.on("finish", async () => {
    const duration = Date.now() - start;
    const { statusCode } = res;

    let level = "info";
    let message = `${method} ${originalUrl} → ${statusCode} (${duration}ms)`;

    if (duration > SLOW_THRESHOLD_MS) {
      level = "warn";
      message = `Slow response: ${method} ${originalUrl} → ${statusCode} (${duration}ms) — exceeds ${SLOW_THRESHOLD_MS}ms threshold`;
    } else if (statusCode >= 500) {
      level = "error";
      message = `Server error: ${method} ${originalUrl} → ${statusCode} (${duration}ms)`;
    } else if (statusCode >= 400) {
      level = "warn";
      message = `Client error: ${method} ${originalUrl} → ${statusCode} (${duration}ms)`;
    }

    await Log("backend", level, "middleware", message);
  });

  next();
}

module.exports = { httpLogger };