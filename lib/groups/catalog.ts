// Plain module (safe in the browser): GRID Groups options and limits.
import { FEATURES } from "@/lib/entitlements/catalog";

export const GROUP_CATEGORIES = {
  producers: "Producers",
  artists: "Artists",
  vocalists: "Vocalists",
  djs: "DJs",
  musicians: "Session musicians",
  engineers: "Engineers",
  industry: "Music business",
  local: "Local scene",
} as const;
export type GroupCategory = keyof typeof GROUP_CATEGORIES;
export const isGroupCategory = (v: unknown): v is GroupCategory => typeof v === "string" && v in GROUP_CATEGORIES;

export const POST_KINDS = {
  discussion: { label: "Discussion", hint: "Ask or share something" },
  collab: { label: "Looking to collab", hint: "Find someone to work with" },
  feedback: { label: "Feedback request", hint: "Get notes on a track or mix" },
  gig: { label: "Gig or job", hint: "Paid work, open slots, auditions" },
} as const;
export type PostKind = keyof typeof POST_KINDS;
export const isPostKind = (v: unknown): v is PostKind => typeof v === "string" && v in POST_KINDS;

/** Addresses that belong to GRID pages, never to a group. */
export const RESERVED_SLUGS = new Set(["new", "create", "edit", "admin", "manage", "settings", "api", "mine"]);

/** Ready-made rules owners can add with one click. */
export const SUGGESTED_RULES = [
  "Be kind and respectful.",
  "No spam, self-promo only in the weekly thread.",
  "Give feedback before asking for it.",
  "Gig posts must include date, city and fee.",
  "Credit people for their work.",
  "No sharing other people's music without permission.",
];

/** How many groups a member can create, by plan (from the plan engine). Joining is always unlimited. */
export const GROUP_LIMITS = FEATURES.groups_owned.values;

export type Group = {
  id: string;
  slug: string;
  name: string;
  description: string;
  rules: string;
  category: GroupCategory;
  city: string | null;
  visibility: "public" | "private";
  owner_id: string | null;
  official: boolean;
  member_count: number;
  post_count: number;
  last_post_at: string | null;
  created_at: string;
};

export type Viewer = { signedIn: boolean; status: "none" | "active" | "pending" | "banned"; role: "owner" | "admin" | "member" | null; siteAdmin: boolean };

export const canModerate = (v: Viewer) => v.siteAdmin || (v.status === "active" && (v.role === "owner" || v.role === "admin"));
export const canRead = (g: Pick<Group, "visibility">, v: Viewer) => g.visibility === "public" || v.status === "active" || v.siteAdmin;

export function slugifyGroup(name: string) {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 70);
}

/** Compact member count: 950, 1.2K, 12K. */
export const compact = (n: number) => (n < 1000 ? String(n) : n < 10000 ? `${(n / 1000).toFixed(1).replace(/\.0$/, "")}K` : `${Math.round(n / 1000)}K`);
