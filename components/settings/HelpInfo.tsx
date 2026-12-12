"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { Accessibility, BadgeCheck, Briefcase, Building2, Check, ChevronRight, Cookie, FileText, Flag, Megaphone, Moon, Rocket, Search, Smartphone, Sparkles, Sun, Ticket, Type } from "lucide-react";
import { settingsCard as card } from "./SettingsShell";
import { openCookieSettings, useConsent } from "@/lib/consent";
import { A11Y_EVENT, INSTALL_READY, readA11y, saveA11y, type A11y, type TextSize } from "@/lib/a11y";
import { PROMO_PLANS } from "@/lib/promote/catalog";
import { AD_PLANS } from "@/lib/ads/catalog";

const gbp = (p: number) => `£${(p / 100).toFixed(p % 100 ? 2 : 0)}`;
const btn = "text-xs font-bold rounded-full px-3 py-1.5 border border-gray-300 dark:border-zinc-700 text-gray-700 dark:text-gray-300 hover:border-emerald-500 hover:text-emerald-700 whitespace-nowrap inline-flex items-center gap-1";
const primary = "text-xs font-bold rounded-full px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white whitespace-nowrap inline-flex items-center gap-1";

function Section({ title, intro, children, testid }: { title: string; intro?: string; children: React.ReactNode; testid?: string }) {
  return (
    <section className={`${card} p-5`} data-testid={testid}>
      <h1 className="text-2xl font-bold text-gray-900 dark:text-white">{title}</h1>
      {intro && <p className="text-sm text-gray-500 mt-0.5">{intro}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}
function Row({ href, title, sub, external }: { href: string; title: string; sub?: string; external?: boolean }) {
  const inner = <><span className="flex-1 min-w-0"><span className="block text-sm font-semibold text-gray-900 dark:text-white">{title}</span>{sub && <span className="block text-xs text-gray-500">{sub}</span>}</span><ChevronRight className="w-4 h-4 text-gray-400 shrink-0" aria-hidden="true" /></>;
  const cls = "flex items-center gap-2 py-2.5 border-t border-gray-100 dark:border-zinc-800 first:border-0 hover:text-emerald-700";
  return external ? <a href={href} className={cls}>{inner}</a> : <Link href={href} className={cls}>{inner}</Link>;
}
const Facts = ({ items }: { items: string[] }) => <ul className="space-y-1.5 text-sm text-gray-700 dark:text-gray-300">{items.map((t) => <li key={t} className="flex gap-2"><Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />{t}</li>)}</ul>;

export function HelpCenter() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const topics = [["Payments & refunds", "payments", Ticket], ["Selling & payouts", "earnings", Briefcase], ["Bookings", "bookings", BadgeCheck], ["Licensing & tickets", "marketplace", FileText]] as const;
  return (
    <Section title="Help Center" intro="Answers in seconds, or a real person when you need one." testid="tab-help">
      <form role="search" onSubmit={(e) => { e.preventDefault(); router.push(`/faq${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ""}`); }} className="flex items-center gap-2 rounded-lg border border-gray-300 dark:border-zinc-700 px-3 py-2 focus-within:ring-2 focus-within:ring-emerald-500">
        <Search className="w-4 h-4 text-gray-400" aria-hidden="true" />
        <label htmlFor="help-q" className="sr-only">Search help</label>
        <input id="help-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search help (refunds, payouts, tickets…)" className="flex-1 bg-transparent text-sm text-gray-900 dark:text-white outline-none" />
        <button type="submit" className={primary}>Search</button>
      </form>
      <div className="grid grid-cols-2 gap-2 mt-3">{topics.map(([t, id, I]) => <Link key={id} href={`/faq#${id}`} className="rounded-lg bg-gray-50 dark:bg-zinc-800 p-3 flex items-center gap-2 text-sm font-semibold text-gray-800 dark:text-gray-200 hover:bg-emerald-50 dark:hover:bg-emerald-900/20"><I className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />{t}</Link>)}</div>
      <div className="mt-3">
        <Row href="/orders/problems" title="Problem with an order" sub="Your money is held until it's sorted · refunds" />
        <button type="button" onClick={() => window.dispatchEvent(new Event("grid-open-guide"))} className="w-full text-left flex items-center gap-2 py-2.5 border-t border-gray-100 dark:border-zinc-800 hover:text-emerald-700" data-testid="ask-remi"><span className="flex-1"><span className="block text-sm font-semibold text-gray-900 dark:text-white">Ask Remi, the GRID guide</span><span className="block text-xs text-gray-500">Instant answers, any time</span></span><ChevronRight className="w-4 h-4 text-gray-400" aria-hidden="true" /></button>
        <Row href="/contact" title="Contact us" sub="Send the GRID team a message" />
        <Row href="/contact?topic=safety" title="Report abuse or a safety issue" sub="Urgent danger? Call 999 first." />
      </div>
    </Section>
  );
}

export function PrivacyTerms() {
  const consent = useConsent();
  return (
    <Section title="Privacy & Terms" intro="The rules for using GRID, and your rights over your data." testid="tab-privacy">
      <div className="rounded-lg bg-emerald-50 dark:bg-emerald-900/20 p-3 text-sm text-emerald-900 dark:text-emerald-200 flex flex-wrap items-center gap-2" data-testid="consent-now">
        <Cookie className="w-4 h-4" aria-hidden="true" /><b>Your cookie choice:</b> {consent === "all" ? "essential + music and video players" : consent === "essential" ? "essential only" : "not chosen yet"}
        <button type="button" onClick={openCookieSettings} className="underline font-semibold">Change</button>
      </div>
      <div className="mt-3">
        <Row href="/terms" title="Terms of Service" />
        <Row href="/privacy" title="Privacy Policy" />
        <Row href="/cookies" title="Cookie Policy" />
        <Row href="/refund-policy" title="Refund Policy" />
        <Row href="/legal" title="Legal Centre" sub="Copyright, curator rules and more" />
        <Row href="/licensing" title="Music licence agreement" sub="Shown in full before every licence is signed" />
      </div>
      <h2 className="mt-5 text-sm font-bold text-gray-900 dark:text-white">Your rights (UK GDPR)</h2>
      <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">You can see, download, correct or delete your data, and object to how it&apos;s used. You can also complain to the Information Commissioner&apos;s Office (ico.org.uk).</p>
      <div className="flex flex-wrap gap-2 mt-3">
        <a href="/api/me/export" download className={btn}>Download my data</a>
        <Link href="/profile/edit" className={btn}>Correct my details</Link>
        <Link href="/settings/privacy#delete-h" className={btn}>Delete my account</Link>
        <a href="mailto:hello@grid.app" className={btn}>hello@grid.app</a>
      </div>
    </Section>
  );
}

export function AdChoices() {
  return (
    <Section title="Ad Choices" intro="How ads and promotions work on GRID." testid="tab-ad">
      <Facts items={["No advertising cookies or tracking pixels", "We never sell your personal data", "Ads aren't based on what you browse on other sites", "Paid content is always labelled “Promoted” or “Sponsored”"]} />
      <h2 className="mt-5 text-sm font-bold text-gray-900 dark:text-white">Why you see an ad</h2>
      <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">A member or business paid to show it on GRID. Sponsored cards are shown to everyone, not picked for you. Promoted posts are boosted by their creators and take turns fairly.</p>
      <h2 className="mt-4 text-sm font-bold text-gray-900 dark:text-white">Your controls</h2>
      <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">Choose which cookies you allow, and tell us about any ad that&apos;s misleading or breaks our rules.</p>
      <div className="flex flex-wrap gap-2 mt-3">
        <button type="button" onClick={openCookieSettings} className={btn} data-testid="ad-cookies"><Cookie className="w-3.5 h-3.5" aria-hidden="true" />Cookie settings</button>
        <Link href="/contact?topic=advertising" className={btn} data-testid="ad-report"><Flag className="w-3.5 h-3.5" aria-hidden="true" />Report an ad</Link>
        <Link href="/cookies" className={btn}>Cookie Policy</Link>
      </div>
    </Section>
  );
}

function Toggle({ on, label, k, set }: { on: boolean; label: string; k: "reduceMotion" | "underlineLinks"; set: (p: Partial<A11y>) => void }) {
  return (
    <label className="flex items-center justify-between py-3 border-t border-gray-100 dark:border-zinc-800 text-sm text-gray-800 dark:text-gray-200 cursor-pointer">
      <span>{label}</span>
      <input type="checkbox" role="switch" checked={on} onChange={(e) => set({ [k]: e.target.checked })} className="peer sr-only" data-testid={`a11y-${k}`} />
      <span aria-hidden="true" className={`w-10 h-6 rounded-full relative transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-emerald-500 ${on ? "bg-emerald-600" : "bg-gray-300 dark:bg-zinc-600"}`}><span className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all ${on ? "right-1" : "left-1"}`} /></span>
    </label>
  );
}

export function AccessibilityTab() {
  const [a, setA] = useState<A11y | null>(null);
  const { theme, setTheme } = useTheme();
  useEffect(() => {
    const sync = () => setA(readA11y());
    const t = setTimeout(sync, 0);
    window.addEventListener(A11Y_EVENT, sync);
    return () => { clearTimeout(t); window.removeEventListener(A11Y_EVENT, sync); };
  }, []);
  const set = (patch: Partial<A11y>) => { const next = { ...(a ?? readA11y()), ...patch }; saveA11y(next); setA(next); };
  return (
    <Section title="Accessibility" intro="Make GRID easier to read and use. Saved on this device." testid="tab-accessibility">
      <p className="text-sm font-bold flex items-center gap-1.5 text-gray-900 dark:text-white"><Type className="w-4 h-4 text-emerald-600" aria-hidden="true" />Text size</p>
      <div className="grid grid-cols-3 gap-2 mt-2" role="radiogroup" aria-label="Text size">
        {(["normal", "large", "larger"] as TextSize[]).map((s) => (
          <button key={s} type="button" role="radio" aria-checked={a?.text === s} onClick={() => set({ text: s })} className={`rounded-lg border py-2 font-semibold capitalize ${s === "large" ? "text-base" : s === "larger" ? "text-lg" : "text-sm"} ${a?.text === s ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-900/20 text-emerald-800 dark:text-emerald-300" : "border-gray-200 dark:border-zinc-700 text-gray-700 dark:text-gray-300"}`} data-testid={`a11y-text-${s}`}>{s}</button>
        ))}
      </div>
      <div className="mt-3">
        <Toggle on={!!a?.reduceMotion} label="Reduce motion (fewer animations)" k="reduceMotion" set={set} />
        <Toggle on={!!a?.underlineLinks} label="Underline links" k="underlineLinks" set={set} />
        <div className="flex items-center justify-between py-3 border-t border-gray-100 dark:border-zinc-800 text-sm text-gray-800 dark:text-gray-200">
          <span>Theme</span>
          <span className="inline-flex rounded-full border border-gray-300 dark:border-zinc-700 p-0.5" role="radiogroup" aria-label="Theme">
            {([["light", Sun, "Light"], ["dark", Moon, "Dark"]] as const).map(([v, I, l]) => <button key={v} type="button" role="radio" aria-checked={theme === v} onClick={() => setTheme(v)} className={`px-3 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1 ${theme === v ? "bg-emerald-600 text-white" : "text-gray-700 dark:text-gray-300"}`}><I className="w-3.5 h-3.5" aria-hidden="true" />{l}</button>)}
          </span>
        </div>
      </div>
      <h2 className="mt-4 text-sm font-bold text-gray-900 dark:text-white flex items-center gap-1.5"><Accessibility className="w-4 h-4 text-emerald-600" aria-hidden="true" />Our accessibility statement</h2>
      <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">We aim for GRID to meet WCAG 2.2 level AA: it works with a keyboard and screen readers, images have text alternatives, and colours meet contrast guidelines. Some parts, like third-party music players, may not fully meet this yet. If something stops you using GRID, tell us and we&apos;ll help, including another way to do the task.</p>
      <Link href="/contact?topic=general" className={`${btn} mt-3`} data-testid="a11y-report">Report an accessibility barrier</Link>
    </Section>
  );
}

export function Advertise() {
  const from = Math.min(...PROMO_PLANS.map((p) => p.pence));
  const items = [
    { I: Rocket, t: "Boost a post, gig, listing or profile", s: `From ${gbp(from)} for 24 hours · results in Boost`, href: "/boost", cta: "Start" },
    { I: Megaphone, t: "Sponsored card on Home", s: `${AD_PLANS.basic.name} ${gbp(AD_PLANS.basic.pence)} / ${AD_PLANS.basic.days} days · ${AD_PLANS.premium.name} ${gbp(AD_PLANS.premium.pence)} / ${AD_PLANS.premium.days} days`, href: "/advertise", cta: "Start" },
    { I: Sparkles, t: "Billboard", s: "Top-of-page spot for launches and big shows", href: "/billboard", cta: "See details" },
  ];
  return (
    <Section title="Advertise on GRID" intro="Reach artists, producers, promoters and fans across the UK." testid="tab-advertising">
      <div className="space-y-2">
        {items.map(({ I, t, s, href, cta }) => (
          <div key={t} className="flex items-center gap-3 rounded-lg border border-gray-200 dark:border-zinc-700 p-3">
            <I className="w-5 h-5 text-emerald-600 shrink-0" aria-hidden="true" />
            <div className="flex-1 min-w-0"><p className="text-sm font-bold text-gray-900 dark:text-white">{t}</p><p className="text-xs text-gray-500">{s}</p></div>
            <Link href={href} className={primary}>{cta}</Link>
          </div>
        ))}
      </div>
      <p className="text-xs text-gray-500 mt-3">Every ad is labelled as paid. Ads must follow the UK Advertising Codes (CAP Code) and GRID&apos;s rules: no misleading claims, no hidden prices. GRID can refuse or remove ads that break them.</p>
      <Link href="/contact?topic=advertising" className="mt-2 inline-block text-xs font-bold text-emerald-700 dark:text-emerald-400">Bigger campaign? Talk to us →</Link>
    </Section>
  );
}

export function BusinessServices() {
  return (
    <Section title="Business Services" intro="For promoters, venues, labels and brands." testid="tab-business">
      <p className="text-sm font-bold flex items-center gap-1.5 text-gray-900 dark:text-white"><Building2 className="w-4 h-4 text-emerald-600" aria-hidden="true" />GRID for Business</p>
      <Facts items={["Hire DJs, artists and crews with payment held until the gig is done", "Team spending limits and approvals", "Talent insights to find who fits your night", "One spreadsheet of spending for your accountant"]} />
      <div className="flex flex-wrap gap-2 mt-4">
        <Link href="/industry" className={primary}>Hire talent</Link>
        <Link href="/business" className={btn}>GRID for Business</Link>
        <Link href="/business/admin" className={btn}>Admin Center</Link>
        <Link href="/bookings" className={btn}>Booking offers</Link>
      </div>
    </Section>
  );
}

export function GetApp() {
  const [ready, setReady] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [ios, setIos] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => {
      setReady(!!window.__gridInstall);
      setInstalled(window.matchMedia?.("(display-mode: standalone)").matches ?? false);
      setIos(/iphone|ipad|ipod/i.test(navigator.userAgent));
    }, 0);
    const on = () => setReady(true);
    window.addEventListener(INSTALL_READY, on);
    return () => { clearTimeout(t); window.removeEventListener(INSTALL_READY, on); };
  }, []);
  async function install() {
    const e = window.__gridInstall;
    if (!e) return;
    await e.prompt();
    const r = await e.userChoice.catch(() => ({ outcome: "dismissed" as const }));
    window.__gridInstall = null;
    setReady(false);
    if (r.outcome === "accepted") setInstalled(true);
  }
  return (
    <Section title="Get the GRID app" intro="Opens like an app from your home screen, with notifications. No app store needed." testid="tab-app">
      <p className="text-sm font-bold flex items-center gap-1.5 text-gray-900 dark:text-white"><Smartphone className="w-4 h-4 text-emerald-600" aria-hidden="true" />Install GRID on this device</p>
      {installed ? <p className="mt-2 text-sm text-emerald-700 dark:text-emerald-400 font-semibold" data-testid="app-installed">GRID is installed on this device.</p>
        : ready ? <button type="button" onClick={install} className={`${primary} mt-2`} data-testid="app-install">Install GRID</button>
        : <p className="mt-2 text-sm text-gray-600 dark:text-gray-400" data-testid="app-manual">{ios ? "On iPhone or iPad: tap Share, then “Add to Home Screen”." : "In your browser menu, choose “Install app” or “Add to Home screen”."}</p>}
      <ul className="mt-3 text-xs text-gray-500 space-y-1">
        <li>iPhone / iPad (Safari): Share → Add to Home Screen</li>
        <li>Android (Chrome): menu ⋮ → Install app</li>
        <li>Computer (Chrome or Edge): the install icon in the address bar</li>
      </ul>
    </Section>
  );
}

export function AboutTab() {
  return (
    <Section title="About GRID" intro="The music industry network. Find collaborators, book sessions, get paid." testid="tab-about">
      <Facts items={["Book and get booked with payment held safely until the work is done", "Sell beats, merch, gear, tickets and licences", "Go live, get tips and build your fanbase"]} />
      <p className="text-xs text-gray-500 mt-3">GRID Music Ltd · registered in England and Wales · secure payments by Stripe</p>
      <div className="mt-2">
        <Row href="/about" title="Our story" />
        <Row href="/contact" title="Contact us" />
        <Row href="/faq" title="Help & FAQ" />
        <Row href="/legal" title="Legal Centre" />
      </div>
    </Section>
  );
}
