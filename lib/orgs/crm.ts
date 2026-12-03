// GRID Business contacts and tasks: labels and input checks (pure, unit-tested).
export const CONTACT_KINDS = [
  { id: "artist", label: "Artist" }, { id: "venue", label: "Venue" }, { id: "promoter", label: "Promoter" }, { id: "label", label: "Label" },
  { id: "agent", label: "Agent" }, { id: "manager", label: "Manager" }, { id: "press", label: "Press / media" }, { id: "brand", label: "Brand / sponsor" },
  { id: "supplier", label: "Supplier" }, { id: "other", label: "Other" },
] as const;
export const CONTACT_STATUS = [
  { id: "lead", label: "New lead", tone: "blue" }, { id: "talking", label: "In talks", tone: "amber" },
  { id: "working", label: "Working together", tone: "emerald" }, { id: "past", label: "Past", tone: "gray" },
] as const;
export const LOG_KINDS = [{ id: "note", label: "Note" }, { id: "call", label: "Call" }, { id: "email", label: "Email" }, { id: "meeting", label: "Meeting" }] as const;
export const TASK_STATUS = [{ id: "todo", label: "To do" }, { id: "doing", label: "Doing" }, { id: "done", label: "Done" }] as const;
export const PRIORITIES = [{ id: "low", label: "Low" }, { id: "normal", label: "Normal" }, { id: "high", label: "High" }] as const;
export const label = (list: readonly { id: string; label: string }[], id: string) => list.find((x) => x.id === id)?.label ?? id;

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, max) : "");
const long = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const oneOf = <T extends { id: string }>(list: readonly T[], v: unknown, d: string) => (list.find((x) => x.id === v)?.id ?? d);
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function checkContact(b: Record<string, unknown>) {
  const name = str(b.name, 120);
  if (!name) return { error: "Add a name." } as const;
  const email = str(b.email, 200).toLowerCase();
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: "That email doesn't look right." } as const;
  let website = str(b.website, 300);
  if (website && !/^https?:\/\//i.test(website)) website = `https://${website}`;
  if (website) { try { const u = new URL(website); if (!/^https?:$/.test(u.protocol) || !u.hostname.includes(".")) throw 0; } catch { return { error: "That website doesn't look right." } as const; } }
  const phone = str(b.phone, 40).replace(/[^0-9+()\-\s]/g, "");
  const tags = [...new Set((Array.isArray(b.tags) ? b.tags : typeof b.tags === "string" ? b.tags.split(",") : []).map((t) => str(t, 30).toLowerCase()).filter(Boolean))].slice(0, 10);
  return { row: {
    name, company: str(b.company, 120) || null, kind: oneOf(CONTACT_KINDS, b.kind, "other"), status: oneOf(CONTACT_STATUS, b.status, "lead"),
    email: email || null, phone: phone || null, city: str(b.city, 80) || null, website: website || null, tags, notes: long(b.notes, 4000) || null,
    owner_id: typeof b.owner_id === "string" && UUID.test(b.owner_id) ? b.owner_id : null,
  } } as const;
}

export function checkTask(b: Record<string, unknown>) {
  const title = str(b.title, 200);
  if (!title) return { error: "Give the task a title." } as const;
  const due = str(b.due_date, 10);
  if (due && !/^\d{4}-\d{2}-\d{2}$/.test(due)) return { error: "Pick a due date." } as const;
  return { row: {
    title, details: long(b.details, 4000) || null, status: oneOf(TASK_STATUS, b.status, "todo"), priority: oneOf(PRIORITIES, b.priority, "normal"),
    due_date: due || null, assignee_id: typeof b.assignee_id === "string" && UUID.test(b.assignee_id) ? b.assignee_id : null,
    contact_id: typeof b.contact_id === "string" && UUID.test(b.contact_id) ? b.contact_id : null,
  } } as const;
}

/** "Overdue", "Due today", "Due tomorrow", "Due 12 Dec". */
export function dueLabel(due: string | null, status: string, today = new Date().toISOString().slice(0, 10)) {
  if (!due) return null;
  if (status === "done") return `Was due ${new Date(due + "T12:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`;
  const days = Math.round((Date.parse(due + "T00:00:00Z") - Date.parse(today + "T00:00:00Z")) / 86400000);
  if (days < 0) return { text: `Overdue by ${-days} day${days === -1 ? "" : "s"}`, late: true };
  if (days === 0) return { text: "Due today", late: false, soon: true };
  if (days === 1) return { text: "Due tomorrow", late: false, soon: true };
  return { text: `Due ${new Date(due + "T12:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`, late: false };
}

const esc = (v: unknown) => { const s = v === null || v === undefined ? "" : Array.isArray(v) ? v.join("; ") : String(v); const safe = /^[=+\-@]/.test(s) ? `'${s}` : s; return /[",\n]/.test(safe) || safe !== s ? `"${safe.replace(/"/g, '""')}"` : safe; };
export function contactsCsv(rows: Record<string, unknown>[]) {
  const cols = ["name", "company", "kind", "status", "email", "phone", "city", "website", "tags", "last_contacted_at", "notes"];
  return [cols.join(","), ...rows.map((r) => cols.map((c) => esc(r[c])).join(","))].join("\n");
}
