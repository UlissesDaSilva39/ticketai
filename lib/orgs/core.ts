// GRID Business rules: organisation types, roles and what each role can do.
// Pure and unit-tested; every API route checks these before acting.
export const ORG_KINDS = [
  { id: "label", label: "Record label" }, { id: "venue", label: "Venue" }, { id: "promoter", label: "Promoter" },
  { id: "management", label: "Management" }, { id: "agency", label: "Booking agency" }, { id: "studio", label: "Studio" },
  { id: "collective", label: "Collective or crew" }, { id: "publisher", label: "Publisher" }, { id: "other", label: "Other" },
] as const;
export const kindLabel = (k: string) => ORG_KINDS.find((x) => x.id === k)?.label ?? "Organisation";

export type Role = "owner" | "admin" | "member" | "viewer";
export const ROLES: { id: Role; label: string; can: string }[] = [
  { id: "owner", label: "Owner", can: "Everything, including deleting the organisation and choosing the owner" },
  { id: "admin", label: "Admin", can: "Manage the team and all the organisation's work" },
  { id: "member", label: "Member", can: "Add and edit contacts, tasks, bookings and contract drafts" },
  { id: "viewer", label: "Viewer", can: "See everything, change nothing" },
];
export const roleLabel = (r: string) => ROLES.find((x) => x.id === r)?.label ?? r;
const RANK: Record<Role, number> = { owner: 4, admin: 3, member: 2, viewer: 1 };
export const isRole = (r: unknown): r is Role => typeof r === "string" && r in RANK;

export type Action = "view" | "edit" | "manage_team" | "manage_org" | "delete_org" | "transfer";
/** Can someone with this role do this? */
export function can(role: Role | null | undefined, action: Action): boolean {
  if (!role) return false;
  const need: Record<Action, number> = { view: 1, edit: 2, manage_team: 3, manage_org: 3, delete_org: 4, transfer: 4 };
  return RANK[role] >= need[action];
}

/** Can `actor` give `target` the role `to` (or remove them when `to` is null)? Admins can't touch owners or make owners. */
export function canChangeMember(actor: Role, target: Role, to: Role | null): boolean {
  if (!can(actor, "manage_team")) return false;
  if (actor === "admin" && (target === "owner" || to === "owner")) return false;
  return true;
}

/** "Peckham Sound Ltd" → "peckham-sound-ltd" (3–40 chars). */
export function slugify(name: string) {
  const s = name.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40).replace(/-+$/, "");
  return s.length >= 3 ? s : `${s || "org"}-${Math.random().toString(36).slice(2, 6)}`;
}

export const ACTIVITY: Record<string, string> = {
  "org.create": "created the organisation", "org.update": "updated the organisation details",
  "member.invite": "invited", "member.accept": "joined", "member.decline": "declined the invitation",
  "member.role": "changed the role of", "member.remove": "removed", "member.leave": "left the team", "owner.transfer": "made the owner:",
  "contact.create": "added a contact", "contact.delete": "deleted a contact", "contact.export": "downloaded the contacts", "task.create": "added a task", "task.done": "completed a task",
  "booking.create": "added to the calendar", "booking.confirmed": "confirmed", "booking.cancelled": "cancelled", "booking.pencil": "pencilled", "booking.delete": "removed from the calendar",
  "contract.create": "started a contract", "contract.sent": "marked as sent", "contract.signed": "marked as signed", "contract.cancelled": "cancelled the contract", "contract.delete": "deleted a draft contract",
};
