

const axios  = require("axios");
const path   = require("path");
const { Log } = require(path.join(__dirname, "../logging_middleware/logger"));

const BASE_URL = "http://4.224.186.213/evaluation-service";
const getToken = () => process.env.API_TOKEN || "";


const TYPE_WEIGHT = { Placement: 3, Result: 2, Event: 1 };


class MinHeap {
  constructor() { this.heap = []; }
  size()  { return this.heap.length; }
  peek()  { return this.heap[0]; }

  push(item) {
    this.heap.push(item);
    this._bubbleUp(this.heap.length - 1);
  }

  pop() {
    const top  = this.heap[0];
    const last = this.heap.pop();
    if (this.heap.length > 0) {
      this.heap[0] = last;
      this._sinkDown(0);
    }
    return top;
  }

  _bubbleUp(i) {
    while (i > 0) {
      const p = Math.floor((i - 1) / 2);
      if (this.heap[p].score <= this.heap[i].score) break;
      [this.heap[p], this.heap[i]] = [this.heap[i], this.heap[p]];
      i = p;
    }
  }

  _sinkDown(i) {
    const n = this.heap.length;
    while (true) {
      let smallest = i;
      const l = 2 * i + 1, r = 2 * i + 2;
      if (l < n && this.heap[l].score < this.heap[smallest].score) smallest = l;
      if (r < n && this.heap[r].score < this.heap[smallest].score) smallest = r;
      if (smallest === i) break;
      [this.heap[smallest], this.heap[i]] = [this.heap[i], this.heap[smallest]];
      i = smallest;
    }
  }
}


async function calcScore(notification) {
  const weight = TYPE_WEIGHT[notification.Type] ?? 1;

  if (!TYPE_WEIGHT[notification.Type]) {
    await Log("backend", "warn", "utils",
      `Unknown notification type "${notification.Type}" for ID ${notification.ID} — defaulting weight to 1`);
  }

  const ts         = new Date(notification.Timestamp).getTime();
  const minutesAgo = (Date.now() - ts) / 60000;
  const recency    = Math.max(0, 1000 - minutesAgo);
  const score      = weight * 1000 + recency;

  await Log("backend", "debug", "utils",
    `Score for ${notification.ID}: type=${notification.Type}(w=${weight}), ` +
    `minutesAgo=${minutesAgo.toFixed(1)}, recency=${recency.toFixed(2)}, score=${score.toFixed(2)}`);

  return score;
}


async function getTopN(notifications, n = 10) {
  await Log("backend", "info", "service",
    `Building top-${n} priority inbox from ${notifications.length} notifications using min-heap`);

  const heap = new MinHeap();
  let evicted = 0;

  for (const notif of notifications) {
    const score = await calcScore(notif);
    const entry = { score, notif };

    if (heap.size() < n) {
      heap.push(entry);
      await Log("backend", "debug", "service",
        `Heap push (size ${heap.size()}/${n}): ID=${notif.ID}, score=${score.toFixed(2)}`);
    } else if (score > heap.peek().score) {
      const removed = heap.pop();
      heap.push(entry);
      evicted++;
      await Log("backend", "debug", "service",
        `Heap evict: removed ID=${removed.notif.ID}(score=${removed.score.toFixed(2)}), ` +
        `inserted ID=${notif.ID}(score=${score.toFixed(2)})`);
    }
  }

  await Log("backend", "info", "service",
    `Heap complete — top-${n} selected, ${evicted} lower-priority notifications evicted`);

 
  const results = [];
  while (heap.size() > 0) results.push(heap.pop());
  results.reverse();

  await Log("backend", "debug", "service",
    `Top-${n} sorted descending by priority score`);

  return results;
}


async function fetchNotifications() {
  await Log("backend", "info", "service",
    "Fetching notifications from evaluation API");

  try {
    const res = await axios.get(`${BASE_URL}/notifications`, {
      headers: { Authorization: `Bearer ${getToken()}` },
    });
    const notifications = res.data.notifications;
    await Log("backend", "info", "service",
      `Notification fetch successful — received ${notifications.length} notifications`);

    // Log type distribution
    const counts = notifications.reduce((acc, n) => {
      acc[n.Type] = (acc[n.Type] || 0) + 1;
      return acc;
    }, {});
    await Log("backend", "debug", "service",
      `Notification type distribution: ${JSON.stringify(counts)}`);

    return notifications;
  } catch (err) {
    const status = err.response?.status ?? "NO_RESPONSE";
    await Log("backend", "fatal", "service",
      `Failed to fetch notifications — HTTP ${status}: ${err.message}`);
    throw err;
  }
}

async function logResults(topN) {
  await Log("backend", "info", "handler",
    `Priority Inbox — displaying top ${topN.length} notifications`);

  for (const [idx, entry] of topN.entries()) {
    const { Type, Timestamp, Message, ID } = entry.notif;
    await Log("backend", "info", "handler",
      `Rank ${idx + 1}: [${Type}] "${Message}" | ID=${ID} | ` +
      `Timestamp=${Timestamp} | Score=${entry.score.toFixed(2)}`);
  }
}


async function main() {
  await Log("backend", "info", "config",
    "Priority Inbox service starting up");
  await Log("backend", "debug", "config",
    `Environment: NODE_ENV=${process.env.NODE_ENV || "development"}, ` +
    `API_TOKEN=${getToken() ? "set" : "NOT SET — protected routes may fail"}`);

  if (!getToken()) {
    await Log("backend", "warn", "config",
      "API_TOKEN not set — requests to protected notification API will likely fail");
  }

  let notifications;
  try {
    notifications = await fetchNotifications();
  } catch (err) {
    await Log("backend", "fatal", "service",
      `Startup aborted — notification fetch failed: ${err.message}`);
    process.exit(1);
  }

  if (!notifications || notifications.length === 0) {
    await Log("backend", "warn", "service",
      "No notifications returned from API — nothing to rank");
    return;
  }

  const TOP_N = 10;
  await Log("backend", "info", "service",
    `Computing top-${TOP_N} priority notifications`);

  const top10 = await getTopN(notifications, TOP_N);
  await logResults(top10);

  await Log("backend", "info", "service",
    "Demonstrating O(log N) insertion for a simulated incoming notification");

  const incoming = {
    ID: "simulated-new-00001",
    Type: "Placement",
    Message: "Dream company just opened applications",
    Timestamp: new Date().toISOString(),
  };
  await Log("backend", "debug", "service",
    `Simulated incoming notification: Type=${incoming.Type}, ID=${incoming.ID}`);


  const updated = await getTopN([...notifications, incoming], TOP_N);
  await Log("backend", "info", "service",
    `Top-${TOP_N} after new notification — ` +
    `rank 1: [${updated[0].notif.Type}] "${updated[0].notif.Message}" ` +
    `(score=${updated[0].score.toFixed(2)})`);

  await Log("backend", "info", "config",
    "Priority Inbox service finished successfully");
}

main().catch(async (err) => {
  await Log("backend", "fatal", "service",
    `Unhandled error in main(): ${err.message}`);
  process.exit(1);
});