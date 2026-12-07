// GRID performance tests: load and spike, using autocannon.
//
//   npm run perf:load    -> 50 users at once for 2 minutes
//   npm run perf:spike   -> 10 users, then a jump to 200 users for 30 s, then back to 10 (recovery)
//   npm run perf:smoke   -> 5 users for 10 s (quick check that the script and site work)
//
// Settings (environment variables):
//   BASE_URL     where to test (default http://localhost:3000). Use a Vercel *preview* URL, not live, unless you mean it.
//   AUTH_COOKIE  optional "Cookie" header of a signed-in TEST account, to test signed-in pages (/home, /promote...).
//                Without it only public pages are tested. Never use a real member's cookie.
//   USERNAME     a public profile username for /u/<name> and /epk/<name> (default "demo").
//   LOAD_USERS, LOAD_SECONDS, SPIKE_BASE, SPIKE_PEAK, SPIKE_SECONDS  override the sizes.
//
// Only GET requests are sent: nothing is created, changed or paid for.
// Results are printed and saved to tests/perf/results/<mode>-<time>.json.
import autocannon from "autocannon";
import { mkdirSync, writeFileSync } from "node:fs";

const BASE = (process.env.BASE_URL || "http://localhost:3000").replace(/\/$/, "");
const COOKIE = process.env.AUTH_COOKIE || "";
const USER = process.env.USERNAME || "demo";
const mode = process.argv[2] || "smoke";
const num = (k, d) => Number(process.env[k]) || d;

// What a typical visit looks like. weight = share of the users on that page.
const ENDPOINTS = [
  { name: "Landing page", path: "/", weight: 10 },
  { name: "Plans (/pro)", path: "/pro", weight: 5 },
  { name: "EPK (public)", path: `/epk/${USER}`, weight: 10 },
  { name: "Home feed page", path: "/home", weight: 20, auth: true },
  { name: "Feed API", path: "/api/posts", weight: 25, auth: true },
  { name: "Profile page", path: `/u/${USER}`, weight: 10, auth: true },
  { name: "Promote page", path: "/promote", weight: 10, auth: true },
  { name: "Reviewers API", path: "/api/pitch/reviewers", weight: 10, auth: true },
].filter((e) => COOKIE || !e.auth);

// Pass marks (common targets for a web app of this size).
const LIMITS = { p97ms: 1500, errorPct: 1 };

function split(total) {
  const sum = ENDPOINTS.reduce((a, e) => a + e.weight, 0);
  return ENDPOINTS.map((e) => ({ ...e, users: Math.max(1, Math.round((total * e.weight) / sum)) }));
}

// Ctrl+C stops every running test cleanly.
const running = new Set();
process.on("SIGINT", () => running.forEach((i) => i.stop()));

function hit(ep, seconds) {
  return new Promise((resolve, reject) => {
    const inst = autocannon(
      {
        url: BASE + ep.path,
        connections: ep.users,
        duration: seconds,
        timeout: 10,
        headers: { ...(COOKIE ? { cookie: COOKIE } : {}), "user-agent": "grid-perf-test", accept: "text/html,application/json" },
      },
      (err, r) => {
        running.delete(inst);
        return err ? reject(err) : resolve(r);
      },
    );
    running.add(inst);
  });
}

async function stage(label, users, seconds) {
  process.stdout.write(`\n▶ ${label}: ${users} users for ${seconds}s … `);
  const eps = split(users);
  const results = await Promise.all(eps.map((e) => hit(e, seconds)));
  const rows = eps.map((e, i) => {
    const r = results[i];
    const total = r.requests.total || 0;
    const bad = (r.errors || 0) + (r.timeouts || 0) + (r.non2xx || 0);
    return {
      endpoint: e.name,
      users: e.users,
      requests: total,
      perSec: Math.round(r.requests.average),
      p50: r.latency.p50,
      p97: r.latency.p97_5,
      p99: r.latency.p99,
      max: r.latency.max,
      errorPct: total ? +((bad / total) * 100).toFixed(2) : 100,
    };
  });
  const total = rows.reduce((a, r) => a + r.requests, 0);
  const summary = {
    stage: label,
    users,
    seconds,
    requests: total,
    perSec: Math.round(rows.reduce((a, r) => a + r.perSec, 0)),
    p97: Math.max(...rows.map((r) => r.p97)),
    errorPct: total ? +((rows.reduce((a, r) => a + (r.errorPct * r.requests) / 100, 0) / total) * 100).toFixed(2) : 100,
  };
  console.log("done");
  console.table(rows.map((r) => ({ Endpoint: r.endpoint, Users: r.users, "Req/s": r.perSec, "p50 ms": r.p50, "p97.5 ms": r.p97, "p99 ms": r.p99, "Max ms": r.max, "Errors %": r.errorPct })));
  console.log(`  Total: ${summary.requests} requests · ${summary.perSec} req/s · worst p97.5 ${summary.p97} ms · errors ${summary.errorPct}%`);
  return { summary, rows };
}

const plans = {
  smoke: [["Smoke", 5, 10]],
  load: [
    ["Warm-up", 10, 15],
    ["Load", num("LOAD_USERS", 50), num("LOAD_SECONDS", 120)],
  ],
  spike: [
    ["Baseline", num("SPIKE_BASE", 10), 20],
    ["Spike", num("SPIKE_PEAK", 200), num("SPIKE_SECONDS", 30)],
    ["Recovery", num("SPIKE_BASE", 10), 30],
  ],
};
if (!plans[mode]) {
  console.error(`Unknown mode "${mode}". Use: smoke, load or spike.`);
  process.exit(2);
}

console.log(`GRID ${mode} test → ${BASE}  (${COOKIE ? "signed-in + public pages" : "public pages only"})`);
const stages = [];
for (const [label, users, secs] of plans[mode]) stages.push(await stage(label, users, secs));

const main = stages.find((s) => ["Load", "Spike", "Smoke"].includes(s.summary.stage)) ?? stages[0];
const recovery = stages.find((s) => s.summary.stage === "Recovery");
const baseline = stages.find((s) => s.summary.stage === "Baseline");
const checks = [
  [`${main.summary.stage}: 97.5% of requests under ${LIMITS.p97ms} ms`, main.summary.p97 <= LIMITS.p97ms],
  [`${main.summary.stage}: errors under ${LIMITS.errorPct}%`, main.summary.errorPct <= LIMITS.errorPct],
  ...(recovery && baseline ? [["Recovery: back to normal speed after the spike (p97.5 within 2x of baseline)", recovery.summary.p97 <= Math.max(2 * baseline.summary.p97, 300)]] : []),
];
console.log("\nResult:");
for (const [t, ok] of checks) console.log(`  ${ok ? "PASS" : "FAIL"}  ${t}`);

mkdirSync(new URL("./results/", import.meta.url), { recursive: true });
const file = new URL(`./results/${mode}-${new Date().toISOString().replace(/[:.]/g, "-")}.json`, import.meta.url);
writeFileSync(file, JSON.stringify({ mode, base: BASE, signedIn: !!COOKIE, at: new Date().toISOString(), limits: LIMITS, stages, checks }, null, 2));
console.log(`\nSaved: ${file.pathname}`);
process.exit(checks.every(([, ok]) => ok) ? 0 : 1);
