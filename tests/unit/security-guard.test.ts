import { test } from "node:test";
import assert from "node:assert/strict";
import { csrfReason } from "../../lib/security/request-guard";

const h = (o: Record<string, string>) => new Headers(o);
const HOST = "ticketai-grid-8779.vercel.app";

test("csrf: reads (GET/HEAD/OPTIONS) are never blocked", () => {
  for (const m of ["GET", "HEAD", "OPTIONS"]) assert.equal(csrfReason(m, "/api/posts/create", h({ origin: "https://evil.example" }), HOST), null);
});

test("csrf: same-site browser requests pass", () => {
  assert.equal(csrfReason("POST", "/api/posts/create", h({ origin: `https://${HOST}`, "sec-fetch-site": "same-origin" }), HOST), null);
});

test("csrf: another website's POST is refused (by Origin or by Sec-Fetch-Site)", () => {
  assert.match(String(csrfReason("POST", "/api/posts/create", h({ origin: "https://evil.example" }), HOST)), /evil\.example/);
  assert.ok(csrfReason("DELETE", "/api/remix/tracks/x/files", h({ "sec-fetch-site": "cross-site" }), HOST));
  assert.ok(csrfReason("POST", "/api/me/delete", h({ origin: "null" }), HOST));
  assert.ok(csrfReason("POST", "/api/me/delete", h({ origin: "not a url" }), HOST));
});

test("csrf: look-alike hosts don't pass", () => {
  assert.ok(csrfReason("POST", "/api/x", h({ origin: `https://${HOST}.evil.example` }), HOST));
  assert.ok(csrfReason("POST", "/api/x", h({ origin: `https://evil-${HOST}` }), HOST));
});

test("csrf: server-to-server calls (no Origin) and webhooks / cron are allowed", () => {
  assert.equal(csrfReason("POST", "/api/posts/create", h({}), HOST), null);
  assert.equal(csrfReason("POST", "/api/stripe/webhook", h({ origin: "https://evil.example" }), HOST), null);
  assert.equal(csrfReason("POST", "/api/webhooks/stripe", h({ "sec-fetch-site": "cross-site" }), HOST), null);
  assert.equal(csrfReason("GET", "/api/cron/services", h({}), HOST), null);
});

test("csrf: an allowed extra origin (e.g. staging) passes", () => {
  assert.equal(csrfReason("POST", "/api/x", h({ origin: "https://staging.grid.example" }), HOST, ["https://staging.grid.example"]), null);
});
