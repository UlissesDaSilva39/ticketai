// GRID plan engine: what each plan unlocks, in ONE place.
//
// Every feature check in GRID reads from here (server: lib/entitlements/server.ts).
// To change what a plan gets, change it here, or override it without code in the
// `plan_features` table (supabase/migrations/20261209000000_plan_features.sql).
//
// Plans unlock FEATURES only. They never grant admin rights or access to other
// people's private data (blueprint §3.3).
import type { Tier } from "@/lib/pro";

export const TIERS: Tier[] = ["free", "pro", "premium"];

type Def<T extends number | boolean> = { label: string; values: Record<Tier, T> };

export const FEATURES = {
  new_chats_per_week: { label: "New conversations you can start each week", values: { free: 5, pro: 30, premium: Infinity } } as Def<number>,
  groups_owned: { label: "Groups you can run", values: { free: 1, pro: 3, premium: 10 } } as Def<number>,
  gear_fee_rate: { label: "GRID fee on gear sales (paid by the seller)", values: { free: 0.06, pro: 0.06, premium: 0.03 } } as Def<number>,
  seller_fee_rate: { label: "GRID selling fee on Marketplace and Licensing sales", values: { free: 0.1, pro: 0.1, premium: 0.05 } } as Def<number>,
  monthly_post_boosts: { label: "Free post boosts each month (pinned 24h)", values: { free: 0, pro: 0, premium: 1 } } as Def<number>,
  see_profile_viewers: { label: "See who viewed your profile", values: { free: false, pro: false, premium: true } } as Def<boolean>,
  pro_badge: { label: "Pro badge on your profile and posts", values: { free: false, pro: true, premium: true } } as Def<boolean>,
  advanced_analytics: { label: "Profile and post analytics", values: { free: false, pro: true, premium: true } } as Def<boolean>,
  link_ai: { label: "“Ask my AI” on your GRID Link", values: { free: false, pro: true, premium: true } } as Def<boolean>,
  link_hide_badge: { label: "Remove the “Made with GRID” badge from your GRID Link", values: { free: false, pro: true, premium: true } } as Def<boolean>,
  insights_days: { label: "Days of GRID Link and Insights history", values: { free: 28, pro: 730, premium: 730 } } as Def<number>,
  insights_ai_report: { label: "AI monthly report on your Insights", values: { free: false, pro: true, premium: true } } as Def<boolean>,
  writer_brief_pitch: { label: "Pitch your songs to Writers Room briefs", values: { free: false, pro: true, premium: true } } as Def<boolean>,
  writer_rooms: { label: "Writers Room songs you can run at once", values: { free: 2, pro: Infinity, premium: Infinity } } as Def<number>,
  remix_contests: { label: "Run remix contests on your tracks", values: { free: false, pro: true, premium: true } } as Def<boolean>,
  remix_contest_featured: { label: "Your remix contests featured at the top of GRID Remix", values: { free: false, pro: false, premium: true } } as Def<boolean>,
  royalty_statements: { label: "Royalty statements you can import", values: { free: 1, pro: Infinity, premium: Infinity } } as Def<number>,
  fan_email_export: { label: "Download your fan email list", values: { free: false, pro: false, premium: true } } as Def<boolean>,
  ai_drafts_per_day: { label: "AI assistant drafts per day (Career, Booking, Marketing)", values: { free: 5, pro: 40, premium: 150 } } as Def<number>,
  orgs_owned: { label: "GRID Business organisations you can own", values: { free: 1, pro: 3, premium: 10 } } as Def<number>,
  team_seats: { label: "Team members per organisation (owner's plan)", values: { free: 3, pro: 10, premium: 50 } } as Def<number>,
} as const;

export type FeatureKey = keyof typeof FEATURES;
export type FeatureValue<K extends FeatureKey> = (typeof FEATURES)[K]["values"]["free"];
export type Entitlements = { [K in FeatureKey]: FeatureValue<K> };

export const isFeatureKey = (v: unknown): v is FeatureKey => typeof v === "string" && v in FEATURES;

/** The built-in entitlements for a tier (no database overrides). */
export function defaultsFor(tier: Tier): Entitlements {
  return Object.fromEntries(Object.entries(FEATURES).map(([k, f]) => [k, f.values[tier]])) as Entitlements;
}

/** "Unlimited" for Infinity, otherwise the number. */
export const limitLabel = (n: number) => (Number.isFinite(n) ? String(n) : "Unlimited");
