import type { Metadata } from "next";
import { PLANS } from "@/lib/pro";
import { FEATURES } from "@/lib/entitlements/catalog";
import PlanBilling, { type PlanRow } from "@/components/settings/PlanBilling";

export const metadata: Metadata = { title: "Plan & billing | GRID", description: "Your GRID plan, payments and receipts, and the clubs you support." };

const fmt = (v: number | boolean, kind: "num" | "pct" | "bool") =>
  kind === "bool" ? (v ? "✓" : "—") : kind === "pct" ? `${Math.round(Number(v) * 100)}%` : Number.isFinite(v as number) ? (v === 0 ? "—" : String(v)) : "Unlimited";

// The comparison is built from GRID's plan settings, so it always matches what each plan really gets.
const ROWS: { key: keyof typeof FEATURES; label: string; kind: "num" | "pct" | "bool" }[] = [
  { key: "team_seats", label: "Team members per business", kind: "num" },
  { key: "seller_fee_rate", label: "GRID fee on your sales", kind: "pct" },
  { key: "new_chats_per_week", label: "New conversations a week", kind: "num" },
  { key: "advanced_analytics", label: "Profile & post analytics", kind: "bool" },
  { key: "see_profile_viewers", label: "See who viewed your profile", kind: "bool" },
  { key: "talent_insights_full", label: "Full Talent insights + download", kind: "bool" },
  { key: "monthly_post_boosts", label: "Free post boosts every month", kind: "num" },
  { key: "groups_owned", label: "Groups you can run", kind: "num" },
];

export default function PlanBillingPage() {
  const rows: PlanRow[] = ROWS.map((r) => {
    const v = FEATURES[r.key].values as Record<"free" | "pro" | "premium", number | boolean>;
    return { label: r.label, free: fmt(v.free, r.kind), pro: fmt(v.pro, r.kind), premium: fmt(v.premium, r.kind) };
  });
  const prices = { pro: { month: PLANS.pro.pence, year: PLANS.pro.yearlyPence }, premium: { month: PLANS.premium.pence, year: PLANS.premium.yearlyPence } };
  return <PlanBilling rows={rows} prices={prices} />;
}
