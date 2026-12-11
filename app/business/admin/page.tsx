import Link from "next/link";
import { redirect } from "next/navigation";
import { Activity, BarChart3, Building2, CreditCard, Download, Inbox, Megaphone, Settings, ShieldCheck, Users, type LucideIcon } from "lucide-react";
import { createAdminClient } from "@/lib/supabase/admin";
import { entitlement } from "@/lib/entitlements/server";
import { ACTIVITY, can, kindLabel, roleLabel, type Role } from "@/lib/orgs/core";
import { currentUser, ownerIds } from "@/lib/orgs/server";
import { SPEND_COLS, limitsFor, names, overview, settingsFor, type SpendRow } from "@/lib/orgs/admin-server";
import { gbp } from "@/lib/orgs/spend";
import { OrgSettings, TeamManager } from "@/components/business/OrgClient";
import { AskToSpend, LimitsTable, RequestList, RulesForm, type ReqView } from "@/components/business/AdminClient";
import PlanCard from "@/components/trust/PlanCard";

export const dynamic = "force-dynamic";
export const metadata = { title: "Admin Center | GRID Business" };

const TABS: { id: string; label: string; Icon: LucideIcon; admin?: boolean }[] = [
  { id: "overview", label: "Overview", Icon: BarChart3 },
  { id: "approvals", label: "Approvals", Icon: Inbox },
  { id: "team", label: "Team & roles", Icon: Users },
  { id: "billing", label: "Billing", Icon: CreditCard, admin: true },
  { id: "listings", label: "Listings & ads", Icon: Megaphone },
  { id: "page", label: "Business page", Icon: Building2, admin: true },
  { id: "activity", label: "Activity log", Icon: Activity },
  { id: "settings", label: "Spending rules", Icon: Settings, admin: true },
];
const ORDER: Record<string, number> = { owner: 0, admin: 1, member: 2, viewer: 3 };
const card = "bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 shadow-sm";
const h2 = "font-bold text-gray-900 dark:text-white";

type Log = { id: number; actor_id: string | null; action: string; subject_id: string | null; details: Record<string, unknown> | null; created_at: string };
function describe(l: Log, who: Map<string, string>) {
  const d = l.details ?? {};
  const subject = l.subject_id ? ` ${who.get(l.subject_id) ?? "someone"}` : "";
  const to = typeof d.to === "string" ? ` → ${roleLabel(d.to)}` : l.action === "member.invite" && typeof d.role === "string" ? ` as ${roleLabel(d.role)}` : "";
  const what = typeof d.title === "string" ? `: “${d.title}”` : typeof d.name === "string" ? `: “${d.name}”` : "";
  const amount = typeof d.amount_pence === "number" ? ` (${gbp(d.amount_pence)})` : l.action === "limit.set" ? ` to ${d.limit_pence === null ? "no limit" : gbp(Number(d.limit_pence))}` : "";
  return `${ACTIVITY[l.action] ?? l.action}${subject}${to}${what}${amount}`;
}
const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

function ActivityList({ rows, who }: { rows: Log[]; who: Map<string, string> }) {
  if (!rows.length) return <p className="text-sm text-gray-500">Nothing yet.</p>;
  return (
    <ol className="divide-y divide-gray-100 dark:divide-zinc-800">{rows.map((l) => (
      <li key={l.id} className="py-2 flex gap-3 text-sm"><span className="text-xs text-gray-500 w-28 shrink-0 tabular-nums pt-0.5">{when(l.created_at)}</span>
        <span className="text-gray-800 dark:text-gray-200"><b>{l.actor_id ? who.get(l.actor_id) ?? "Someone" : "GRID"}</b> {describe(l, who)}</span></li>
    ))}</ol>
  );
}

export default async function AdminCenter({ searchParams }: { searchParams: Promise<{ org?: string; tab?: string }> }) {
  const sp = await searchParams;
  const user = await currentUser();
  if (!user) redirect(`/login?redirect=${encodeURIComponent(`/business/admin${sp.org ? `?org=${sp.org}` : ""}`)}`);
  const admin = createAdminClient();
  const { data: mine } = await admin.from("org_members").select("org_id, role").eq("user_id", user.id).eq("status", "active").limit(50);
  const ids = (mine ?? []).map((m) => m.org_id as string);
  const { data: orgRows } = ids.length ? await admin.from("orgs").select("id, name, slug, kind, city, created_at").in("id", ids) : { data: [] };
  const roleOf = new Map((mine ?? []).map((m) => [m.org_id as string, m.role as Role]));
  const orgs = (orgRows ?? []).sort((a, b) => ORDER[roleOf.get(a.id as string) ?? "viewer"] - ORDER[roleOf.get(b.id as string) ?? "viewer"] || String(a.name).localeCompare(String(b.name)));

  if (!orgs.length) {
    return (
      <div className="bg-[#f4f2ee] dark:bg-black min-h-screen">
        <div className="mx-auto max-w-2xl px-4 py-10">
          <div className={`${card} p-8 text-center`}>
            <ShieldCheck className="w-10 h-10 text-emerald-600 mx-auto" aria-hidden="true" />
            <h1 className="text-2xl font-bold mt-3 text-gray-900 dark:text-white">Admin Center</h1>
            <p className="text-sm text-gray-600 dark:text-gray-400 mt-2">Run your label, venue, promotions, management or studio with your team: roles, approvals, spending limits, billing and a permanent activity log.</p>
            <Link href="/workspace" className="mt-5 inline-block text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2.5 rounded-full">Create a business page (free)</Link>
            <p className="text-xs text-gray-500 mt-3">Already on a team? Ask an admin to invite your @username.</p>
          </div>
        </div>
      </div>
    );
  }

  const org = orgs.find((o) => o.slug === sp.org) ?? orgs[0];
  const role = roleOf.get(org.id as string)!;
  const isAdmin = can(role, "manage_team");
  const tab = TABS.some((t) => t.id === sp.tab) ? sp.tab! : "overview";
  const href = (t: string) => `/business/admin?org=${org.slug}${t === "overview" ? "" : `&tab=${t}`}`;
  const orgId = org.id as string;

  const s = await settingsFor(orgId);
  const limitOf = await limitsFor(orgId, s);
  const [ov, membersRes, reqRes, logRes] = await Promise.all([
    overview(orgId, s),
    admin.from("org_members").select("user_id, role, status").eq("org_id", orgId),
    (() => { let q = admin.from("org_spend_requests").select(SPEND_COLS).eq("org_id", orgId).order("created_at", { ascending: false }).limit(100); if (!isAdmin) q = q.eq("requester_id", user.id); return q; })(),
    admin.from("org_activity").select("id, actor_id, action, subject_id, details, created_at").eq("org_id", orgId).order("id", { ascending: false }).limit(tab === "activity" ? 100 : 8),
  ]);
  const members = (membersRes.data ?? []) as { user_id: string; role: Role; status: string }[];
  const reqs = (reqRes.data ?? []) as SpendRow[];
  const log = (logRes.data ?? []) as Log[];
  const who = await names([...members.map((m) => m.user_id), ...reqs.flatMap((r) => [r.requester_id ?? "", r.decided_by ?? ""]), ...log.flatMap((l) => [l.actor_id ?? "", l.subject_id ?? ""])]);
  const view: ReqView[] = reqs.map((r) => ({ ...r, requester: who.get(r.requester_id ?? "") ?? "A former member", decider: who.get(r.decided_by ?? "") ?? "an admin" }));
  const waiting = view.filter((r) => r.status === "waiting");
  const myLimit = limitOf(user.id, role);
  const limitText = isAdmin ? "As an admin you don't need approval; this records the spend in the log." : role === "viewer" ? "Viewers can't ask to spend." : myLimit === null ? "You have no limit: it's recorded in the log." : myLimit === 0 ? "Every request goes to an admin." : `Up to ${gbp(myLimit)} per item is approved straight away.`;
  const limitFor = Object.fromEntries(members.map((m) => { const l = limitOf(m.user_id, m.role); return [m.user_id, l === null ? "" : l === 0 ? "Always asks" : `Over their ${gbp(l)} limit`]; }));
  const b = ov.budget;


  const adminOnly = <div className={`${card} p-6 text-sm text-gray-600 dark:text-gray-400`}>Only admins and owners can see this. You&apos;re {roleLabel(role)} in {org.name as string}.</div>;

  let body: React.ReactNode;
  if (tab === "overview") {
    body = (
      <>
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
          <div className={`${card} p-4`}><p className="text-xs text-gray-500">Approved spend this month</p><p className="text-2xl font-bold mt-1 tabular-nums">{gbp(b.spent)}</p><p className={`text-xs ${b.over ? "text-red-600 font-bold" : "text-gray-500"}`}>{b.budget === null ? (isAdmin ? <Link href={href("settings")} className="text-emerald-700 hover:underline">Set a monthly budget</Link> : "No monthly budget") : b.over ? `Over the ${gbp(b.budget)} budget` : `of ${gbp(b.budget)} budget · ${gbp(b.left!)} left`}</p>
            {b.pct !== null && <div className="mt-2 h-1.5 rounded-full bg-gray-100 dark:bg-zinc-800 overflow-hidden" role="img" aria-label={`${b.pct}% of the budget used`}><div className={`h-full ${b.over ? "bg-red-500" : "bg-emerald-600"}`} style={{ width: `${b.pct}%` }} /></div>}</div>
          <Link href={href("approvals")} className={`${card} p-4 hover:border-emerald-500`}><p className="text-xs text-gray-500">Waiting for approval</p><p className="text-2xl font-bold mt-1 tabular-nums">{ov.waiting}</p><p className="text-xs text-gray-500">{isAdmin ? "Team members ask, admins decide" : "Your requests and the team's"}</p></Link>
          <Link href={href("team")} className={`${card} p-4 hover:border-emerald-500`}><p className="text-xs text-gray-500">Team</p><p className="text-2xl font-bold mt-1 tabular-nums">{ov.members}</p><p className="text-xs text-gray-500">{ov.invited ? `${ov.invited} invited` : "people with access"}</p></Link>
          <Link href={`/workspace/${org.slug}/tasks`} className={`${card} p-4 hover:border-emerald-500`}><p className="text-xs text-gray-500">Open tasks</p><p className="text-2xl font-bold mt-1 tabular-nums">{ov.openTasks ?? "—"}</p><p className="text-xs text-gray-500">{ov.contacts !== null ? `${ov.contacts} contacts in your CRM` : "Tasks and contacts"}</p></Link>
        </div>
        <section className={card} aria-labelledby="w-h">
          <div className="p-4 border-b border-gray-100 dark:border-zinc-800 flex items-center justify-between gap-2"><h2 id="w-h" className={h2}>{isAdmin ? "Needs your approval" : "Your requests"}</h2><Link href={href("approvals")} className="text-xs font-semibold text-emerald-700 hover:underline">{isAdmin ? "All requests" : "Ask to spend"}</Link></div>
          <RequestList orgId={orgId} me={user.id} isAdmin={isAdmin} limitFor={limitFor} requests={isAdmin ? waiting.filter((r) => r.requester_id !== user.id).slice(0, 5) : view.slice(0, 5)} empty={isAdmin ? "Nothing waiting. When a team member asks to spend over their limit, it shows up here." : "You haven't asked to spend anything yet."} />
        </section>
        <div className="grid md:grid-cols-2 gap-4">
          <section className={`${card} p-4`} aria-labelledby="q-h">
            <h2 id="q-h" className={h2}>Quick actions</h2>
            <ul className="mt-2 grid grid-cols-2 gap-2 text-sm font-semibold">
              {[["Invite someone", href("team")], ["Book an artist", "/business#talent"], ["Post a gig for free", "/jobs?post=1"], ["Advertise an event", "/advertise"], ["Add a task", `/workspace/${org.slug}/tasks`], ["Add a contact", `/workspace/${org.slug}/contacts`]].map(([t, h]) => (
                <li key={t}><Link href={h} className="block rounded-lg border border-gray-200 dark:border-zinc-700 px-3 py-2 hover:border-emerald-500 text-gray-800 dark:text-gray-200">{t}</Link></li>
              ))}
            </ul>
          </section>
          <section className={`${card} p-4`} aria-labelledby="a-h">
            <div className="flex items-center justify-between"><h2 id="a-h" className={h2}>Recent activity</h2><Link href={href("activity")} className="text-xs font-semibold text-emerald-700 hover:underline">See all</Link></div>
            <ActivityList rows={log.slice(0, 6)} who={who} />
          </section>
        </div>
      </>
    );
  } else if (tab === "approvals") {
    const others = view.filter((r) => !(isAdmin && r.status === "waiting" && r.requester_id !== user.id));
    body = (
      <>
        {role !== "viewer" && (
          <section className={`${card} p-4`} aria-labelledby="ask-h">
            <h2 id="ask-h" className={h2}>Ask to spend the team&apos;s money</h2>
            <p className="text-xs text-gray-500 mb-3">Booking an artist, an ad, a service or gear. Everything is kept in the permanent log.</p>
            <AskToSpend orgId={orgId} limitText={limitText} />
          </section>
        )}
        {isAdmin && (
          <section className={card} aria-labelledby="wa-h">
            <div className="p-4 border-b border-gray-100 dark:border-zinc-800"><h2 id="wa-h" className={h2}>Waiting for you</h2></div>
            <RequestList orgId={orgId} me={user.id} isAdmin limitFor={limitFor} requests={waiting.filter((r) => r.requester_id !== user.id)} empty="Nothing waiting." />
          </section>
        )}
        <section className={card} aria-labelledby="h-h">
          <div className="p-4 border-b border-gray-100 dark:border-zinc-800 flex items-center justify-between gap-2"><h2 id="h-h" className={h2}>{isAdmin ? "History" : "Your requests"}</h2>
            {isAdmin && <a href={`/api/orgs/${orgId}/spend/export`} className="inline-flex items-center gap-1 text-xs font-bold border border-emerald-600 text-emerald-700 dark:text-emerald-400 px-3 py-1.5 rounded-full hover:bg-emerald-50 dark:hover:bg-emerald-900/20"><Download className="w-3.5 h-3.5" aria-hidden="true" />Download spreadsheet</a>}</div>
          <RequestList orgId={orgId} me={user.id} isAdmin={isAdmin} requests={others} empty="No requests yet." />
        </section>
      </>
    );
  } else if (tab === "team") {
    const people = await names(members.map((m) => m.user_id));
    const { data: profs } = members.length ? await admin.from("profiles").select("id, username").in("id", members.map((m) => m.user_id)) : { data: [] };
    const uname = new Map((profs ?? []).map((p) => [p.id as string, (p.username as string) ?? null]));
    const list = members.map((m) => ({ user_id: m.user_id, role: m.role, status: m.status, username: uname.get(m.user_id) ?? null, name: people.get(m.user_id) ?? "Someone" }))
      .sort((a, b) => ORDER[a.role] - ORDER[b.role] || Number(a.status === "invited") - Number(b.status === "invited") || a.name.localeCompare(b.name));
    const owners = await ownerIds(orgId);
    const seats = Math.max(3, ...(await Promise.all(owners.map((o) => entitlement(o, "team_seats").then(Number).catch(() => 3)))));
    const { data: rows } = await admin.from("org_member_limits").select("user_id, limit_pence").eq("org_id", orgId);
    const custom = new Map((rows ?? []).map((r) => [r.user_id as string, (r.limit_pence as number | null) ?? null]));
    body = (
      <>
        <section className={`${card} p-4`} aria-labelledby="tm-h"><h2 id="tm-h" className={`${h2} mb-3`}>Team &amp; roles</h2>
          <TeamManager orgId={orgId} me={user.id} myRole={role} members={list} seats={seats} /></section>
        {isAdmin && (
          <section className={card} aria-labelledby="lim-h">
            <div className="p-4 border-b border-gray-100 dark:border-zinc-800"><h2 id="lim-h" className={h2}>Spending limits</h2><p className="text-xs text-gray-500">Over their limit, a member&apos;s request comes to you. Leave empty for no limit; 0 means always ask.</p></div>
            <LimitsTable orgId={orgId} defaultLimit={s.default_limit_pence} rows={list.filter((m) => m.status === "active" && m.role !== "viewer").map((m) => ({ user_id: m.user_id, name: m.user_id === user.id ? `${m.name} (you)` : m.name, role: roleLabel(m.role), isAdmin: can(m.role, "manage_team"), limit: custom.get(m.user_id) ?? null, custom: custom.has(m.user_id) }))} />
          </section>
        )}
      </>
    );
  } else if (tab === "billing") {
    body = !isAdmin ? adminOnly : (
      <>
        <section className={`${card} p-4`} aria-labelledby="pl-h"><h2 id="pl-h" className={`${h2} mb-2`}>Your plan</h2>
          <PlanCard empty={<p className="text-sm text-gray-600 dark:text-gray-400">You&apos;re on the free plan: up to 3 people per team. <Link href="/pro" className="font-semibold text-emerald-700 hover:underline">Pro gives 10, Premium 50</Link>.</p>} /></section>
        <div className="grid md:grid-cols-3 gap-3">
          {[["Manage billing", "Card, plan and receipts", "/settings/subscriptions"], ["Payouts", "Money you've earned on GRID", "/payments"], ["Orders", "What you've bought and sold", "/orders"]].map(([t, d, h]) => (
            <Link key={t} href={h} className={`${card} p-4 hover:border-emerald-500`}><p className="font-bold text-sm">{t}</p><p className="text-xs text-gray-500">{d}</p></Link>
          ))}
        </div>
        <section className={`${card} p-4`} aria-labelledby="sp-h"><h2 id="sp-h" className={h2}>Team spending for your accountant</h2>
          <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">Every request, who asked, who decided and when, as a spreadsheet.</p>
          <a href={`/api/orgs/${orgId}/spend/export`} className="mt-3 inline-flex items-center gap-1 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded-full"><Download className="w-3.5 h-3.5" aria-hidden="true" />Download spreadsheet</a></section>
      </>
    );
  } else if (tab === "listings") {
    body = (
      <section className={`${card} p-4`} aria-labelledby="li-h"><h2 id="li-h" className={h2}>Listings &amp; ads</h2>
        <p className="text-xs text-gray-500">Everything you sell and promote on GRID.</p>
        <div className="mt-3 grid sm:grid-cols-2 gap-3">
          {[["Gear, merch & tickets", "Your shop and orders to send", "/seller"], ["Services", "Services you sell and orders", "/services/dashboard"], ["Gigs & jobs", "What you've posted and who applied", "/jobs"], ["Ad campaigns", "Results and budgets", "/advertise/campaigns"], ["Boosts", "Boosted posts, listings and profile", "/boost"], ["Groups", "Communities you run", "/groups"]].map(([t, d, h]) => (
            <Link key={t} href={h} className="rounded-lg border border-gray-200 dark:border-zinc-700 p-3 hover:border-emerald-500"><p className="font-bold text-sm">{t}</p><p className="text-xs text-gray-500">{d}</p></Link>
          ))}
        </div>
        {!isAdmin && <p className="text-xs text-gray-500 mt-3">Spending the team&apos;s money on an ad? <Link href={href("approvals")} className="font-semibold text-emerald-700 hover:underline">Ask an admin first</Link>.</p>}
      </section>
    );
  } else if (tab === "page") {
    body = !isAdmin ? adminOnly : (
      <section className={`${card} p-4`} aria-labelledby="pg-h"><h2 id="pg-h" className={`${h2} mb-3`}>Business details</h2>
        <OrgSettings org={{ id: orgId, name: org.name as string, slug: org.slug as string, kind: org.kind as string, city: (org.city as string | null) ?? null }} canDelete={can(role, "delete_org")} /></section>
    );
  } else if (tab === "activity") {
    body = <section className={`${card} p-4`} aria-labelledby="al-h"><h2 id="al-h" className={h2}>Activity log</h2><p className="text-xs text-gray-500 mb-2">Every team change and spending decision. Permanent: it can&apos;t be edited or deleted.</p><ActivityList rows={log} who={who} /></section>;
  } else {
    body = !isAdmin ? adminOnly : (
      <section className={`${card} p-4`} aria-labelledby="ru-h"><h2 id="ru-h" className={`${h2} mb-3`}>Spending rules</h2>
        <RulesForm orgId={orgId} budget={s.monthly_budget_pence} defaultLimit={s.default_limit_pence} adsNeedApproval={s.ads_need_approval} /></section>
    );
  }

  return (
    <div className="bg-[#f4f2ee] dark:bg-black min-h-screen">
      <div className="mx-auto max-w-[1280px] px-4 py-6 grid grid-cols-12 gap-6">
        <aside className="col-span-12 lg:col-span-3 space-y-3">
          <nav aria-label="Admin Center" className={`${card} p-3`}>
            <p className="px-2 py-1 text-xs font-bold text-gray-500 uppercase tracking-wider flex items-center gap-1"><ShieldCheck className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" /> Admin Center</p>
            <p className="px-2 text-sm font-bold text-gray-900 dark:text-white">{org.name as string}</p>
            <p className="px-2 text-xs text-gray-500">{[kindLabel(org.kind as string), org.city].filter(Boolean).join(" · ")} · you&apos;re {roleLabel(role)}</p>
            <ul className="mt-2 space-y-0.5">{TABS.filter((t) => isAdmin || !t.admin).map(({ id, label, Icon }) => (
              <li key={id}><Link href={href(id)} aria-current={tab === id ? "page" : undefined} className={`flex items-center gap-2 px-2 py-2 rounded-lg text-sm font-semibold transition-colors ${tab === id ? "bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-400" : "text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-zinc-800"}`}>
                <Icon className="w-4 h-4" aria-hidden="true" /><span className="flex-1">{label}</span>
                {id === "approvals" && isAdmin && waiting.filter((r) => r.requester_id !== user.id).length > 0 && <span className="text-[10px] font-bold bg-red-500 text-white rounded-full px-1.5">{waiting.filter((r) => r.requester_id !== user.id).length}</span>}
              </Link></li>
            ))}</ul>
          </nav>
          {orgs.length > 1 && (
            <div className={`${card} p-3`}>
              <p className="px-2 pb-1 text-xs font-bold text-gray-500 uppercase tracking-wider">Your organisations</p>
              <ul>{orgs.map((o) => <li key={o.id as string}><Link href={`/business/admin?org=${o.slug}`} aria-current={o.id === org.id ? "true" : undefined} className={`block px-2 py-1.5 rounded-lg text-sm ${o.id === org.id ? "font-bold text-emerald-700" : "text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-zinc-800"}`}>{o.name as string}</Link></li>)}</ul>
            </div>
          )}
          <Link href={`/workspace/${org.slug}`} className="block px-3 text-xs font-semibold text-gray-500 hover:text-emerald-700">Open the workspace (contacts, tasks) →</Link>
        </aside>
        <main className="col-span-12 lg:col-span-9 space-y-4">
          <h1 className="sr-only">Admin Center: {org.name as string}</h1>
          {body}
        </main>
      </div>
    </div>
  );
}
