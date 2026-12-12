"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { BadgeCheck, Check, Copy, Crown, Download, Gift, KeyRound, Link2, LogOut, Mail, Store, Trash2, Wallet } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useMe } from "@/lib/hooks/useMe";
import SettingsShell, { settingsCard as card } from "./SettingsShell";
import { emailOk, memberSince, passwordProblem } from "@/lib/settings/core";

type Account = {
  email: string | null; emailVerified: boolean; pendingEmail: string | null; memberSince: string | null; lastSignIn: string | null;
  profile: { name: string; username: string | null; avatar: string | null; line: string };
  strength: { pct: number; next: string | null };
  links: { set: string[]; missing: string[] };
  payouts: "none" | "started" | "ready";
  shopify: string | null;
};
type Invite = { path: string; joined: number; goal: number };
const btn = "text-xs font-bold rounded-full px-3 py-1.5 border border-gray-300 dark:border-zinc-700 text-gray-700 dark:text-gray-300 hover:border-emerald-500 hover:text-emerald-700 whitespace-nowrap disabled:opacity-60";
const field = "w-full rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500";

function Row({ icon, title, sub, action, children, testid }: { icon: React.ReactNode; title: string; sub: React.ReactNode; action?: React.ReactNode; children?: React.ReactNode; testid?: string }) {
  return (
    <div className="py-3 border-t border-gray-100 dark:border-zinc-800 first:border-0" data-testid={testid}>
      <div className="flex items-center gap-3">
        <span className="w-9 h-9 rounded-full bg-gray-50 dark:bg-zinc-800 grid place-items-center shrink-0" aria-hidden="true">{icon}</span>
        <div className="flex-1 min-w-0"><p className="text-sm font-bold text-gray-900 dark:text-white">{title}</p><div className="text-xs text-gray-500 truncate">{sub}</div></div>
        {action}
      </div>
      {children}
    </div>
  );
}

function Note({ note, where }: { note: { ok: boolean; text: string; where: string } | null; where: string }) {
  return note?.where === where ? <p role={note.ok ? "status" : "alert"} className={`mt-2 text-xs ${note.ok ? "text-emerald-700 dark:text-emerald-400" : "text-red-600"}`}>{note.text}</p> : null;
}

/** Settings → Account: profile summary, login & security, connections, your data. */
export default function AccountSettings() {
  const { me } = useMe();
  const [a, setA] = useState<Account | null>(null);
  const [failed, setFailed] = useState(false);
  const [invite, setInvite] = useState<Invite | null>(null);
  const [open, setOpen] = useState<"email" | "password" | "shopify" | null>(null);
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [shop, setShop] = useState("");
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState<{ ok: boolean; text: string; where: string } | null>(null);
  const [copied, setCopied] = useState("");

  const load = useCallback(() => {
    fetch("/api/settings/account", { cache: "no-store", credentials: "include" }).then((r) => (r.ok ? r.json() : Promise.reject())).then(setA).catch(() => setFailed(true));
  }, []);
  useEffect(() => {
    load();
    fetch("/api/referrals/me", { cache: "no-store", credentials: "include" }).then((r) => (r.ok ? r.json() : null)).then((d) => d && setInvite(d)).catch(() => undefined);
  }, [load]);

  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const profileUrl = a?.profile.username ? `${origin}/u/${a.profile.username}` : null;
  async function copy(text: string, what: string) {
    try { await navigator.clipboard.writeText(text); setCopied(what); setTimeout(() => setCopied(""), 2000); } catch { /* clipboard blocked */ }
  }
  const say = (where: string, ok: boolean, text: string) => setNote({ where, ok, text });

  async function changeEmail() {
    if (!emailOk(email)) return say("email", false, "Enter a valid email address.");
    if (email.trim().toLowerCase() === a?.email?.toLowerCase()) return say("email", false, "That's already your email.");
    setBusy("email");
    const { error } = await createClient().auth.updateUser({ email: email.trim() }, { emailRedirectTo: `${origin}/settings/account` });
    setBusy("");
    if (error) return say("email", false, error.message || "Couldn't change your email. Try again.");
    say("email", true, `Check ${email.trim()} and click the link to confirm. Your email changes once you do.`);
    setOpen(null); setEmail("");
  }
  async function changePassword() {
    const p = passwordProblem(pw, pw2);
    if (p) return say("password", false, p);
    setBusy("password");
    const { error } = await createClient().auth.updateUser({ password: pw });
    setBusy("");
    if (error) return say("password", false, error.message || "Couldn't change your password. Try again.");
    say("password", true, "Password changed.");
    setOpen(null); setPw(""); setPw2("");
  }
  async function signOutOthers() {
    setBusy("others");
    const { error } = await createClient().auth.signOut({ scope: "others" });
    setBusy("");
    say("others", !error, error ? "Couldn't sign out other devices. Try again." : "Signed out of every other device.");
  }
  async function setupPayouts() {
    setBusy("payouts");
    const r = await fetch("/api/earnings/connect", { method: "POST", credentials: "include" }).catch(() => null);
    const d = await r?.json().catch(() => ({}));
    if (r?.ok && d?.url) return void window.location.assign(d.url);
    setBusy("");
    say("payouts", false, d?.error || "Couldn't open payout set-up. Try again.");
  }
  async function saveShop(remove = false) {
    setBusy("shopify");
    const r = await fetch("/api/shopify/connect", { method: "POST", headers: { "content-type": "application/json" }, credentials: "include", body: JSON.stringify({ shopifyDomain: remove ? "" : shop }) }).catch(() => null);
    const d = await r?.json().catch(() => ({}));
    setBusy("");
    if (!r?.ok) return say("shopify", false, d?.error || "Couldn't save your shop.");
    say("shopify", true, remove ? "Shopify disconnected." : "Shopify connected.");
    setOpen(null); setShop(""); load();
  }

  const pro = me?.pro;
  const rail = (
    <>
      <Link href="/settings/subscriptions" className={`${card} p-4 block hover:border-emerald-500`} data-testid="acct-plan">
        <p className={`text-xs font-bold uppercase flex items-center gap-1 ${pro?.tier === "premium" ? "text-violet-700 dark:text-violet-400" : "text-emerald-700"}`}><Crown className="w-3.5 h-3.5" aria-hidden="true" />Your plan</p>
        <p className="font-bold text-sm mt-1 text-gray-900 dark:text-white">{pro?.active ? `${pro.tier === "premium" ? "Premium" : "Pro"}${pro.trialing ? " · free trial" : ""}` : "Free"}</p>
        <p className="text-xs text-gray-500">{pro?.active ? (pro.until ? `${pro.cancelAtPeriodEnd ? "Ends" : pro.trialing ? "Trial ends" : "Renews"} ${new Date(pro.until).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}` : "Active") : "Upgrade for lower fees, analytics and more."}</p>
        <span className="mt-2 inline-block text-xs font-bold text-emerald-700 dark:text-emerald-400">{pro?.active ? "Plan & billing →" : "See plans →"}</span>
      </Link>
      {invite && (
        <div className={`${card} p-4 border-amber-300 dark:border-amber-800`} data-testid="acct-invite">
          <p className="font-bold text-sm flex items-center gap-1 text-gray-900 dark:text-white"><Gift className="w-4 h-4 text-amber-600" aria-hidden="true" />Get a free month</p>
          <p className="text-xs text-gray-500 mt-1">{invite.goal} friends who join = 1 free month of Pro.</p>
          <div className="h-1.5 rounded-full bg-gray-100 dark:bg-zinc-800 mt-2 overflow-hidden"><div className="h-full bg-amber-500 rounded-full" style={{ width: `${Math.min(100, (invite.joined / invite.goal) * 100)}%` }} /></div>
          <p className="text-[11px] text-gray-500 mt-1">{Math.min(invite.joined, invite.goal)} of {invite.goal} joined</p>
          <button type="button" onClick={() => copy(`${origin}${invite.path}`, "invite")} className="mt-2 text-xs font-bold bg-amber-500 hover:bg-amber-600 text-white px-3 py-1.5 rounded-full">{copied === "invite" ? "Copied ✓" : "Copy invite link"}</button>
        </div>
      )}
    </>
  );

  return (
    <SettingsShell active="/settings/account" rail={rail}>
      <section className={`${card} p-5`} aria-labelledby="acct-h">
        <h1 id="acct-h" className="text-2xl font-bold text-gray-900 dark:text-white">Account</h1>
        <p className="text-sm text-gray-500">Your profile, login and the services you&apos;ve connected.</p>
        {failed && <p className="mt-4 text-sm text-red-600" role="alert">Couldn&apos;t load your account. Refresh to try again.</p>}
        {!a && !failed && <div className="mt-4 h-24 rounded-lg bg-gray-100 dark:bg-zinc-800 animate-pulse" aria-label="Loading" />}
        {a && (
          <>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              {a.profile.avatar
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={a.profile.avatar} alt="" className="w-14 h-14 rounded-full object-cover" />
                : <span className="w-14 h-14 rounded-full bg-emerald-700 text-white grid place-items-center font-bold text-lg" aria-hidden="true">{a.profile.name.slice(0, 1).toUpperCase()}</span>}
              <div className="flex-1 min-w-0">
                <p className="font-bold text-gray-900 dark:text-white truncate" data-testid="acct-name">{a.profile.name}</p>
                <p className="text-xs text-gray-500">{[a.profile.line, memberSince(a.memberSince) ? `member since ${memberSince(a.memberSince)}` : null].filter(Boolean).join(" · ")}</p>
              </div>
              <Link href="/profile/edit" className="text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-full px-3 py-1.5">Edit profile</Link>
            </div>
            {profileUrl && (
              <div className="mt-3 rounded-lg bg-gray-50 dark:bg-zinc-800 p-3 flex items-center gap-2 text-sm">
                <Link2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                <Link href={`/u/${a.profile.username}`} className="flex-1 truncate text-gray-800 dark:text-gray-200 hover:underline" data-testid="acct-link">{profileUrl.replace(/^https?:\/\//, "")}</Link>
                <button type="button" onClick={() => copy(profileUrl, "profile")} className="text-xs font-bold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1"><Copy className="w-3 h-3" aria-hidden="true" />{copied === "profile" ? "Copied" : "Copy"}</button>
              </div>
            )}
            <div className="mt-3" data-testid="acct-strength">
              <div className="flex justify-between text-xs font-semibold text-gray-800 dark:text-gray-200"><span>Profile strength</span><span className="text-emerald-700 dark:text-emerald-400">{a.strength.pct}%</span></div>
              <div className="h-2 rounded-full bg-gray-100 dark:bg-zinc-800 mt-1 overflow-hidden"><div className="h-full bg-emerald-600 rounded-full" style={{ width: `${a.strength.pct}%` }} /></div>
              {a.strength.next && <p className="text-xs text-gray-500 mt-1">Next: <Link href="/profile/edit" className="underline hover:text-emerald-700">{a.strength.next}</Link>. Complete profiles get more bookings.</p>}
            </div>
          </>
        )}
      </section>

      {a && (
        <>
          <section className={`${card} p-5`} aria-labelledby="sec-h">
            <h2 id="sec-h" className="font-bold text-gray-900 dark:text-white">Login &amp; security</h2>
            <Row testid="row-email" icon={<Mail className="w-4 h-4 text-emerald-600" />} title="Email" sub={<>{a.email ?? "No email"}{a.email && (a.emailVerified ? " · verified" : " · not verified yet")}{a.pendingEmail ? ` · changing to ${a.pendingEmail} (check that inbox)` : ""}</>}
              action={<button type="button" onClick={() => { setOpen(open === "email" ? null : "email"); setNote(null); }} className={btn}>Change</button>}>
              {open === "email" && (
                <div className="mt-3 flex flex-wrap gap-2"><label className="flex-1 min-w-48"><span className="sr-only">New email</span><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="New email address" autoComplete="email" className={field} /></label>
                  <button type="button" onClick={changeEmail} disabled={busy === "email"} className="text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-full px-4 py-2 disabled:opacity-60">{busy === "email" ? "Sending…" : "Send confirmation"}</button></div>
              )}
              <Note note={note} where="email" />
            </Row>
            <Row testid="row-password" icon={<KeyRound className="w-4 h-4 text-emerald-600" />} title="Password" sub="Use 8+ characters with a number, and don't reuse it elsewhere"
              action={<button type="button" onClick={() => { setOpen(open === "password" ? null : "password"); setNote(null); }} className={btn}>Change</button>}>
              {open === "password" && (
                <div className="mt-3 grid sm:grid-cols-[1fr_1fr_auto] gap-2">
                  <label><span className="sr-only">New password</span><input type="password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="New password" autoComplete="new-password" className={field} /></label>
                  <label><span className="sr-only">Type it again</span><input type="password" value={pw2} onChange={(e) => setPw2(e.target.value)} placeholder="Type it again" autoComplete="new-password" className={field} /></label>
                  <button type="button" onClick={changePassword} disabled={busy === "password"} className="text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-full px-4 py-2 disabled:opacity-60">{busy === "password" ? "Saving…" : "Save password"}</button>
                </div>
              )}
              <Note note={note} where="password" />
            </Row>
            <Row testid="row-devices" icon={<LogOut className="w-4 h-4 text-emerald-600" />} title="Signed-in devices" sub={`Lost a phone? Sign out everywhere else.${a.lastSignIn ? ` Last sign-in ${new Date(a.lastSignIn).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}.` : ""}`}
              action={<button type="button" onClick={signOutOthers} disabled={busy === "others"} className={btn}>{busy === "others" ? "Signing out…" : "Sign out others"}</button>}>
              <Note note={note} where="others" />
            </Row>
          </section>

          <section className={`${card} p-5`} aria-labelledby="con-h">
            <h2 id="con-h" className="font-bold text-gray-900 dark:text-white">Connected</h2>
            <Row testid="row-payouts" icon={<Wallet className="w-4 h-4 text-emerald-600" />} title="Payouts (Stripe)"
              sub={a.payouts === "ready" ? <span className="text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1"><Check className="w-3 h-3" aria-hidden="true" />Ready: sales, bookings and tips can be withdrawn</span> : a.payouts === "started" ? "Started: finish your bank details with Stripe" : "Not set up. Needed to withdraw sales, bookings and tips"}
              action={a.payouts === "ready" ? <Link href="/payments" className={btn}>Open payouts</Link> : <button type="button" onClick={setupPayouts} disabled={busy === "payouts"} className="text-xs font-bold rounded-full px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white whitespace-nowrap disabled:opacity-60">{busy === "payouts" ? "Opening…" : a.payouts === "started" ? "Finish set-up" : "Set up payouts"}</button>}>
              <Note note={note} where="payouts" />
            </Row>
            <Row testid="row-shopify" icon={<Store className="w-4 h-4 text-emerald-600" />} title="Shopify" sub={a.shopify ? `Connected: ${a.shopify}` : "Sell your merch on GRID from your Shopify store"}
              action={a.shopify ? <button type="button" onClick={() => saveShop(true)} disabled={busy === "shopify"} className={btn}>Disconnect</button> : <button type="button" onClick={() => { setOpen(open === "shopify" ? null : "shopify"); setNote(null); }} className={btn}>Connect</button>}>
              {open === "shopify" && (
                <div className="mt-3 flex flex-wrap gap-2"><label className="flex-1 min-w-48"><span className="sr-only">Shop address</span><input value={shop} onChange={(e) => setShop(e.target.value)} placeholder="your-store.myshopify.com" className={field} /></label>
                  <button type="button" onClick={() => saveShop()} disabled={busy === "shopify"} className="text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-full px-4 py-2 disabled:opacity-60">Connect shop</button></div>
              )}
              <Note note={note} where="shopify" />
            </Row>
            <Row testid="row-links" icon={<BadgeCheck className="w-4 h-4 text-emerald-600" />} title="Music links"
              sub={[...a.links.set.map((n) => `${n} ✓`), ...a.links.missing.map((n) => `${n}: add it`)].join(" · ")}
              action={<Link href="/profile/edit" className={btn}>Edit links</Link>} />
          </section>

          <section className={`${card} p-5`} aria-labelledby="data-h">
            <h2 id="data-h" className="font-bold text-gray-900 dark:text-white">Your data</h2>
            <Row icon={<Download className="w-4 h-4 text-emerald-600" />} title="Download my data" sub="A copy of everything GRID holds about you" action={<a href="/api/me/export" download className={btn}>Download</a>} />
            <Row icon={<Trash2 className="w-4 h-4 text-red-600" />} title="Delete account" sub="Permanently remove your account and content" action={<Link href="/settings/privacy#delete-h" className="text-xs font-bold rounded-full px-3 py-1.5 border border-red-300 text-red-700 hover:bg-red-50 whitespace-nowrap">Delete…</Link>} />
          </section>
        </>
      )}
    </SettingsShell>
  );
}
