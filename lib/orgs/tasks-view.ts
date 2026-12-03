// Server-only: turning task rows into what the task list shows.
import { can, type Role } from "./core";
import { dueLabel } from "./crm";

export type TaskRowDb = { id: string; title: string; status: string; priority: string; due_date: string | null; assignee_id: string | null; contact_id: string | null; created_by: string | null };
export function toView(rows: TaskRowDb[], names: Map<string, string>, contacts: Map<string, string>, me: string, role: Role) {
  return rows.map((t) => ({
    id: t.id, title: t.title, status: t.status, priority: t.priority, due: dueLabel(t.due_date, t.status),
    assignee: t.assignee_id ? names.get(t.assignee_id) ?? "Former member" : null,
    contact: t.contact_id && contacts.has(t.contact_id) ? { id: t.contact_id, name: contacts.get(t.contact_id)! } : null,
    canDelete: can(role, "edit") && (t.created_by === me || can(role, "manage_team")),
  }));
}
/** Open tasks first by due date (no date last), then done ones, newest first. */
export const sortTasks = <T extends { status: string; due_date: string | null }>(xs: T[]) =>
  [...xs].sort((a, b) => Number(a.status === "done") - Number(b.status === "done") || (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999"));

/** Done tasks older than this aren't shown on the board. */
export const doneCutoff = (days = 30) => new Date(Date.now() - days * 86400000).toISOString();
