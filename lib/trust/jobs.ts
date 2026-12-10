// Server-only: the daily trust jobs.
//  1) Renewal reminders 7 days before Pro renews; trial endings 3 days before.
//  2) Emails for price and fee change notices.
//  3) Email backup: one digest of important updates still unread after 24 hours.
import { stripe } from "@/lib/stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { PLANS, planPrice, isPlan } from "@/lib/pro";
import { notifyServer } from "@/lib/notify-server";
import { emailMember, siteUrl } from "./mail";
import { getNotificationSettings } from "./settings";
import { allows, isImportant } from "./categories";
import { fmtDay } from "./terms-core";

const DAY = 86_400_000;
export const RENEWAL_NOTICE_DAYS = 7;
export const TRIAL_NOTICE_DAYS = 3;
export const BACKUP_AFTER_HOURS = 24;

const pounds = (p: number) => `£${(p / 100).toFixed(2)}`;

type SubRow = { user_id: string; stripe_subscription_id: string | null; plan: string; status: string; trial_end: string | null; current_period_end: string | null };

async function amountFor(s: SubRow): Promise<{ pence: number; interval: "month" | "year" }> {
  const plan = isPlan(s.plan) ? s.plan : "pro";
  if (s.stripe_subscription_id) {
    try {
      const sub = await stripe.subscriptions.retrieve(s.stripe_subscription_id);
      const price = (sub.items?.data?.[0] as unknown as { price?: { unit_amount?: number | null; recurring?: { interval?: string } | null } })?.price;
      const interval = price?.recurring?.interval === "year" ? "year" : "month";
      return { pence: price?.unit_amount ?? planPrice(plan, interval), interval };
    } catch {
      /* fall back to the list price */
    }
  }
  return { pence: PLANS[plan].pence, interval: "month" };
}

/** Reminds members before a renewal or the end of a free trial (once per period). */
export async function runRenewalReminders(now = new Date(), limit = 300) {
  const admin = createAdminClient();
  let sent = 0;
  for (const kind of ["renewal", "trial"] as const) {
    const days = kind === "renewal" ? RENEWAL_NOTICE_DAYS : TRIAL_NOTICE_DAYS;
    const col = kind === "renewal" ? "current_period_end" : "trial_end";
    const { data } = await admin
      .from("subscriptions")
      .select("user_id, stripe_subscription_id, plan, status, trial_end, current_period_end")
      .eq("status", kind === "renewal" ? "active" : "trialing")
      .eq("cancel_at_period_end", false)
      .gt(col, now.toISOString())
      .lte(col, new Date(now.getTime() + days * DAY).toISOString())
      .limit(limit);
    for (const s of (data ?? []) as SubRow[]) {
      const periodEnd = (kind === "renewal" ? s.current_period_end : s.trial_end) as string;
      // Claim the reminder first so two runs never send it twice.
      const { error: claimErr } = await admin.from("renewal_reminders").insert({ user_id: s.user_id, period_end: periodEnd, kind });
      if (claimErr) continue;
      const { pence, interval } = await amountFor(s);
      const name = isPlan(s.plan) ? PLANS[s.plan].name : "GRID Pro";
      const when = fmtDay(periodEnd);
      const title = kind === "renewal" ? `Your ${name} plan renews on ${when} for ${pounds(pence)}` : `Your free ${name} trial ends on ${when}`;
      const body =
        kind === "renewal"
          ? "Nothing to do if you're staying. Don't want it? Turn off renewal in one click."
          : `Then it's ${pounds(pence)} a ${interval}. Nothing to do if you're staying. Don't want it? Cancel in one click and pay nothing.`;
      await notifyServer({ userId: s.user_id, type: "plan_renewal", title, body, href: "/pro?renew=off" });
      const settings = await getNotificationSettings(s.user_id);
      if (allows(settings.prefs, "plan_renewal", "email")) {
        const subject = kind === "renewal" ? `Your ${name} renews in ${RENEWAL_NOTICE_DAYS} days (${pounds(pence)} on ${when})` : `Your free ${name} trial ends on ${when}`;
        await emailMember(
          s.user_id,
          subject,
          `${title}.\n\n${body}\n\nDon't renew: ${siteUrl()}/pro?renew=off\n(Sign in, then press "Don't renew". You keep your plan until ${when}.)\n\nNotification settings: ${siteUrl()}/settings/notifications\n\nGRID`
        );
      }
      sent++;
    }
  }
  return sent;
}

type NoteRow = { id: string; user_id: string; type: string; title: string; body: string | null; href: string | null; created_at: string };

/** Emails price and fee change notices (billing email switch respected). */
export async function runTermsEmails(limit = 300) {
  const admin = createAdminClient();
  const { data } = await admin
    .from("notifications")
    .select("id, user_id, type, title, body, href, created_at")
    .eq("type", "terms_change")
    .is("emailed_at", null)
    .order("created_at", { ascending: true })
    .limit(limit);
  let sent = 0;
  for (const n of (data ?? []) as NoteRow[]) {
    const settings = await getNotificationSettings(n.user_id);
    if (allows(settings.prefs, n.type, "email")) {
      const ok = await emailMember(n.user_id, n.title, `${n.title}.\n\n${n.body ?? ""}\n\nMore: ${siteUrl()}${n.href ?? "/pro"}\n\nGRID`);
      if (!ok) continue; // email not set up or failed: try again tomorrow
      sent++;
    }
    await admin.from("notifications").update({ emailed_at: new Date().toISOString() }).eq("id", n.id);
  }
  return sent;
}

/** One email per member listing important updates unread for 24 hours (at most once a day). */
export async function runEmailBackup(now = new Date(), limit = 2000) {
  const admin = createAdminClient();
  const before = new Date(now.getTime() - BACKUP_AFTER_HOURS * 3600_000).toISOString();
  const after = new Date(now.getTime() - 7 * DAY).toISOString();
  const { data } = await admin
    .from("notifications")
    .select("id, user_id, type, title, body, href, created_at")
    .is("read_at", null)
    .is("emailed_at", null)
    .lte("created_at", before)
    .gte("created_at", after)
    .order("created_at", { ascending: true })
    .limit(limit);
  const byUser = new Map<string, NoteRow[]>();
  for (const n of (data ?? []) as NoteRow[]) {
    if (!isImportant(n.type) || n.type === "terms_change" || n.type === "plan_renewal") continue; // those two are emailed already
    byUser.set(n.user_id, [...(byUser.get(n.user_id) ?? []), n]);
  }
  let sent = 0;
  for (const [userId, notes] of byUser) {
    const settings = await getNotificationSettings(userId);
    if (!settings.emailBackup) continue;
    const { data: row } = await admin.from("notification_settings").select("last_backup_at").eq("user_id", userId).maybeSingle();
    if (row?.last_backup_at && now.getTime() - new Date(row.last_backup_at as string).getTime() < 20 * 3600_000) continue;
    const top = notes.slice(-8).reverse();
    const lines = top.map((n) => `• ${n.title}${n.href ? `\n  ${siteUrl()}${n.href}` : ""}`).join("\n");
    const more = notes.length > top.length ? `\n…and ${notes.length - top.length} more in the app.` : "";
    const subject = `You have ${notes.length} update${notes.length === 1 ? "" : "s"} waiting on GRID`;
    const ok = await emailMember(userId, subject, `${subject}:\n\n${lines}${more}\n\nOpen GRID: ${siteUrl()}/notifications\n\nTurn off the email backup in Notification settings: ${siteUrl()}/settings/notifications\n\nGRID`);
    if (!ok) continue;
    const stamp = new Date().toISOString();
    await admin.from("notifications").update({ emailed_at: stamp }).in("id", notes.map((n) => n.id));
    await admin.from("notification_settings").upsert({ user_id: userId, last_backup_at: stamp }, { onConflict: "user_id" });
    sent++;
  }
  return sent;
}

export async function runTrustJobs(now = new Date()) {
  const reminders = await runRenewalReminders(now).catch((e) => (console.error("[trust] reminders:", e), 0));
  const notices = await runTermsEmails().catch((e) => (console.error("[trust] notices:", e), 0));
  const backups = await runEmailBackup(now).catch((e) => (console.error("[trust] backup:", e), 0));
  return { reminders, notices, backups };
}
