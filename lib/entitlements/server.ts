// Server-only: resolve what a member's plan unlocks.
//   const e = await getEntitlements(userId);      // { tier, features }
//   const n = await entitlement(userId, "groups_owned");
import { createAdminClient } from "@/lib/supabase/admin";
import { getTier, type Tier } from "@/lib/pro";
import { liveChanges, joinedAt } from "@/lib/trust/terms-store";
import { applyChanges } from "@/lib/trust/terms-core";
import { FEATURES, defaultsFor, isFeatureKey, type Entitlements, type FeatureKey, type FeatureValue } from "./catalog";

type Override = { plan: Tier; feature_key: string; value: unknown; enabled: boolean };

// Overrides change rarely: keep them for a minute per server instance.
let cache: { at: number; rows: Override[] } | null = null;
const TTL = 60_000;

async function overrides(): Promise<Override[]> {
  if (cache && Date.now() - cache.at < TTL) return cache.rows;
  const { data, error } = await createAdminClient().from("plan_features").select("plan, feature_key, value, enabled");
  // Table not created yet (or unreachable): built-in values only.
  const rows = error ? [] : ((data ?? []) as Override[]);
  cache = { at: Date.now(), rows };
  return rows;
}

/** Coerces an override to the feature's type; null means "ignore it". */
function coerce(key: FeatureKey, v: unknown): number | boolean | null {
  const base = FEATURES[key].values.free;
  if (typeof base === "boolean") return typeof v === "boolean" ? v : null;
  if (v === "unlimited" || v === null) return Infinity;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

export async function entitlementsForTier(tier: Tier): Promise<Entitlements> {
  const out = defaultsFor(tier) as Record<FeatureKey, number | boolean>;
  for (const o of await overrides()) {
    if (o.plan !== tier || !o.enabled || !isFeatureKey(o.feature_key)) continue;
    const v = coerce(o.feature_key, o.value);
    if (v !== null) out[o.feature_key] = v;
  }
  return out as Entitlements;
}

/** A plan's values with scheduled fee changes applied (new members get the new value once it starts). */
async function withTerms(tier: Tier, base: Entitlements, userId: string | null): Promise<Entitlements> {
  const changes = (await liveChanges().catch(() => [])).filter((c) => c.plan === tier && c.subject in base);
  if (!changes.length) return base;
  // Members who joined before a change keep the old value for 12 months after it starts.
  const joined = userId ? await joinedAt(userId).catch(() => null) : null;
  return applyChanges(base, tier, changes, joined);
}

export async function getEntitlements(userId: string): Promise<{ tier: Tier; features: Entitlements }> {
  const tier = await getTier(userId).catch(() => "free" as Tier);
  return { tier, features: await withTerms(tier, await entitlementsForTier(tier), userId) };
}

/** A plan's values for someone joining today (scheduled changes that have started apply). */
export async function entitlementsForNewMember(tier: Tier): Promise<Entitlements> {
  return withTerms(tier, await entitlementsForTier(tier), null);
}

export async function entitlement<K extends FeatureKey>(userId: string, key: K): Promise<FeatureValue<K>> {
  return (await getEntitlements(userId)).features[key];
}

/** For tests: forget cached overrides. */
export function clearEntitlementCache() {
  cache = null;
}
