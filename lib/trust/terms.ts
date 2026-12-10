// Server-only: schedule price and fee changes, and say what they mean for one member.
import { createAdminClient } from "@/lib/supabase/admin";
import { PLANS, getProStatus, type Tier } from "@/lib/pro";
import { entitlementsForNewMember } from "@/lib/entitlements/server";
import { clearTermsCache, joinedAt, liveChanges } from "./terms-store";
import {
  describeChange,
  fmtDay,
  fmtValue,
  isPriceSubject,
  isSubject,
  lockEndsAt,
  planForSubject,
  validateChange,
  type TermsChange,
  type TermsPlan,
  type TermsSubject,
} from "./terms-core";

/** Today's value for a plan (what a change would change from). */
export async function currentValue(subject: TermsSubject, plan: TermsPlan): Promise<number> {
  if (subject === "pro_price") return PLANS.pro.pence;
  if (subject === "premium_price") return PLANS.premium.pence;
  const f = (await entitlementsForNewMember(plan as Tier)) as unknown as Record<string, number>;
  return Number(f[subject]);
}

/** Members a change is about: subscribers for price changes, everyone on the plan for fee changes. */
async function audience(c: Pick<TermsChange, "subject" | "plan">): Promise<string[]> {
  const admin = createAdminClient();
  const plan = planForSubject(c.subject, c.plan);
  const { data: subs } = await admin.from("subscriptions").select("user_id, plan").in("status", ["trialing", "active", "past_due"]).limit(50000);
  const paid = (subs ?? []) as { user_id: string; plan: string }[];
  if (plan !== "free") return paid.filter((s) => s.plan === plan).map((s) => s.user_id);
  const skip = new Set(paid.map((s) => s.user_id));
  const out: string[] = [];
  for (let from = 0; from < 200000; from += 1000) {
    const { data } = await admin.from("profiles").select("id").order("id").range(from, from + 999);
    for (const r of data ?? []) if (!skip.has(r.id as string)) out.push(r.id as string);
    if (!data || data.length < 1000) break;
  }
  return out;
}

async function tellAll(userIds: string[], title: string, body: string, href: string) {
  const admin = createAdminClient();
  for (let i = 0; i < userIds.length; i += 500) {
    const rows = userIds.slice(i, i + 500).map((user_id) => ({ user_id, type: "terms_change", title, body, href }));
    const { error } = await admin.from("notifications").insert(rows);
    if (error) console.error("[terms] notice insert failed:", error.message);
  }
}

const hrefFor = (s: TermsSubject) => (isPriceSubject(s) ? "/pro" : "/earnings");

/** Saves a change and tells everyone it affects (in the app now; by email in the daily job). */
export async function scheduleChange(input: { subject: unknown; plan: unknown; newValue: unknown; effectiveAt: unknown; summary?: unknown }, adminId: string) {
  if (!isSubject(input.subject)) return { error: "Pick what is changing." };
  const plan = planForSubject(input.subject, (input.plan as TermsPlan) ?? "free");
  const oldValue = await currentValue(input.subject, plan);
  const err = validateChange({ ...input, plan }, oldValue);
  if (err) return { error: err };

  const effective = new Date(String(input.effectiveAt));
  const row = {
    subject: input.subject,
    plan,
    old_value: oldValue,
    new_value: Number(input.newValue),
    effective_at: effective.toISOString(),
    summary: String(input.summary ?? "").trim().slice(0, 600),
    created_by: adminId,
  };
  const { data, error } = await createAdminClient().from("terms_changes").insert(row).select("*").single();
  if (error || !data) return { error: error?.message ?? "Couldn't save the change." };
  clearTermsCache();

  const change = data as TermsChange;
  const who = await audience(change);
  const until = fmtDay(lockEndsAt(change));
  const title = `Coming ${fmtDay(effective)}: ${describeChange(change)}`;
  const body = isPriceSubject(change.subject)
    ? `You keep your current price (${fmtValue(change.subject, oldValue)}) until at least ${until}.${row.summary ? " " + row.summary : ""}`
    : `Yours stays ${fmtValue(change.subject, oldValue)} until ${until}.${row.summary ? " " + row.summary : ""}`;
  await tellAll(who, title.charAt(0).toUpperCase() + title.slice(1), body, hrefFor(change.subject));
  return { change, notified: who.length };
}

/** Calls off a change that hasn't started yet, and tells the same members. */
export async function cancelChange(id: string) {
  const admin = createAdminClient();
  const { data } = await admin.from("terms_changes").select("*").eq("id", id).maybeSingle();
  if (!data) return { error: "Change not found." };
  const c = data as TermsChange;
  if (c.cancelled_at) return { error: "Already cancelled." };
  if (new Date(c.effective_at) <= new Date()) return { error: "This change has already started, so it can't be cancelled." };
  const { error } = await admin.from("terms_changes").update({ cancelled_at: new Date().toISOString() }).eq("id", id).is("cancelled_at", null);
  if (error) return { error: error.message };
  clearTermsCache();
  const who = await audience(c);
  await tellAll(who, `Cancelled: ${describeChange(c)} on ${fmtDay(c.effective_at)}`, "Nothing changes for you.", hrefFor(c.subject));
  return { ok: true, notified: who.length };
}

export async function listChanges() {
  const { data } = await createAdminClient().from("terms_changes").select("*").order("effective_at", { ascending: false }).limit(100);
  return ((data ?? []) as TermsChange[]).map((r) => ({ ...r, old_value: Number(r.old_value), new_value: Number(r.new_value) }));
}

export type TermsNotice = {
  id: string;
  subject: TermsSubject;
  startsAt: string;
  started: boolean;
  text: string;
  yours: string | null;
};

/** Changes this member should see a banner about: coming soon, or locked for them. */
export async function noticesFor(userId: string, now = new Date()): Promise<TermsNotice[]> {
  const changes = await liveChanges();
  if (!changes.length) return [];
  const [pro, joined] = await Promise.all([getProStatus(userId), joinedAt(userId)]);
  const tier: TermsPlan = pro.active ? pro.tier : "free";
  const out: TermsNotice[] = [];
  for (const c of changes) {
    const start = new Date(c.effective_at);
    const forMe = isPriceSubject(c.subject) ? pro.source === "subscription" && pro.plan === planForSubject(c.subject, c.plan) : c.plan === tier;
    if (!forMe) continue;
    const locked = !!joined && joined < start && now < lockEndsAt(c);
    if (now >= start && !locked) continue; // started and no lock left: nothing to tell
    const desc = describeChange(c);
    out.push({
      id: c.id,
      subject: c.subject,
      startsAt: c.effective_at,
      started: now >= start,
      text: `${now >= start ? "Since" : "Coming"} ${fmtDay(start)}: ${desc}.`,
      yours: locked ? `Yours stays ${fmtValue(c.subject, Number(c.old_value))} until ${fmtDay(lockEndsAt(c))}.` : null,
    });
  }
  return out;
}
