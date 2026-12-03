import { test } from "node:test";
import assert from "node:assert/strict";
import { checkContact, checkTask, contactsCsv, dueLabel } from "../../lib/orgs/crm";

test("contacts: cleaned, bad email/website refused, tags tidied", () => {
  const ok = checkContact({ name: "  Fabric   bookings ", email: "Bookings@Fabric.example", website: "fabriclondon.com", tags: "Techno, London, techno", kind: "venue", owner_id: "nope" });
  assert.ok("row" in ok);
  if ("row" in ok) {
    assert.equal(ok.row.name, "Fabric bookings");
    assert.equal(ok.row.email, "bookings@fabric.example");
    assert.equal(ok.row.website, "https://fabriclondon.com");
    assert.deepEqual(ok.row.tags, ["techno", "london"]);
    assert.equal(ok.row.owner_id, null);
  }
  assert.ok("error" in checkContact({ name: "" }));
  assert.ok("error" in checkContact({ name: "x", email: "nope" }));
  assert.ok("error" in checkContact({ name: "x", website: "javascript:alert(1)" }));
});

test("tasks and due labels", () => {
  assert.ok("error" in checkTask({ title: " " }));
  const t = checkTask({ title: "Send rider", due_date: "2026-12-10", status: "weird", priority: "high" });
  assert.ok("row" in t && t.row.status === "todo" && t.row.priority === "high");
  assert.deepEqual(dueLabel("2026-12-01", "todo", "2026-12-03"), { text: "Overdue by 2 days", late: true });
  assert.deepEqual(dueLabel("2026-12-03", "doing", "2026-12-03"), { text: "Due today", late: false, soon: true });
  assert.equal(dueLabel(null, "todo"), null);
});

test("contacts CSV neutralises formulas", () => {
  const csv = contactsCsv([{ name: "=HYPERLINK(1)", tags: ["a", "b"] }]);
  assert.ok(csv.split("\n")[1].startsWith(`"'=HYPERLINK(1)"`));
});
