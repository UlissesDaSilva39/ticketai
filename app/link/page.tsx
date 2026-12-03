import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { BarChart3, Link2, MousePointerClick, Sparkles, Users } from "lucide-react";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { Sidebar } from "@/components/sidebar/Sidebar";
import { getEntitlements } from "@/lib/entitlements/server";
import { ctr, DEFAULT_PAGE, type LinkItem, type LinkPage } from "@/lib/link/core";
import LinkEditor from "./LinkEditor";

export const dynamic = "force-dynamic";
export const metadata = { title: "GRID Link | GRID", description: "Your link-in-bio page: music, shows, shop and bookings in one link." };

/** Current time, read outside render for the stats window. */
function nowMs() {
  return Date.now();
}

export default async function LinkEditorPage() {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?redirect=/link");
  const admin = createAdminClient();
  const since = new Date(nowMs() - 28 * 86400000).toISOString();

  const [{ data: profile }, { data: page, error: pageErr }, { data: items }, ent, { data: events }, { count: fans }] = await Promise.all([
    admin.from("profiles").select("username, full_name").eq("id", user.id).maybeSingle(),
    admin.from("link_pages").select("*").eq("user_id", user.id).maybeSingle(),
    admin.from("link_items").select("id, title, url, position, active").eq("user_id", user.id).order("position"),
    getEntitlements(user.id),
    admin.from("link_events").select("type, label, referrer, visitor_hash").eq("page_user_id", user.id).gte("created_at", since).limit(20000),
    admin.from("link_subscribers").select("id", { count: "exact", head: true }).eq("page_user_id", user.id),
  ]);

  const card = "bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 shadow-sm";
  if (pageErr) {
    return (
      <div className="bg-gray-50 dark:bg-zinc-950 min-h-screen p-6">
        <p className={`${card} max-w-xl mx-auto p-8 text-center text-gray-600 dark:text-gray-400`}>GRID Link is being set up. Please check back soon.</p>
      </div>
    );
  }

  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
  const ev = events ?? [];
  const views = ev.filter((e) => e.type === "view");
  const clicks = ev.filter((e) => e.type === "click");
  const visitors = new Set(views.map((v) => v.visitor_hash)).size;
  const count = (arr: { label?: string | null; referrer?: string | null }[], key: "label" | "referrer") => {
    const m = new Map<string, number>();
    for (const e of arr) {
      const k = e[key] || (key === "referrer" ? "Direct / apps" : "Link");
      m.set(k, (m.get(k) ?? 0) + 1);
    }
    return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  };
  const topLinks = count(clicks, "label");
  const topSources = count(views, "referrer");
  const stats = [
    { label: "Visits", value: views.length, sub: `${visitors} people`, Icon: BarChart3 },
    { label: "Link clicks", value: clicks.length, sub: `${ctr(views.length, clicks.length)}% of visits`, Icon: MousePointerClick },
    { label: "Fans on your list", value: fans ?? 0, sub: "all time", Icon: Users },
  ];
  const username = profile?.username ?? null;

  return (
    <div className="bg-gray-50 dark:bg-zinc-950 min-h-screen">
      <div className="mx-auto max-w-[1400px] px-4 sm:px-6 py-6 grid grid-cols-12 gap-6">
        <aside className="col-span-12 lg:col-span-3 hidden lg:block">
          <Sidebar />
        </aside>
        <main className="col-span-12 lg:col-span-9 space-y-5 min-w-0">
          <section className={`${card} p-6`}>
            <h1 className="font-bold text-gray-900 dark:text-white text-2xl flex items-center gap-2"><Link2 className="w-6 h-6 text-emerald-600" aria-hidden="true" /> GRID Link</h1>
            <p className="text-sm text-gray-500 mt-1">One link for your Instagram, TikTok and YouTube bio: your music, shows, shop and bookings in one place. Your GRID events and Marketplace items appear automatically.</p>
          </section>

          <p className="-mb-2 flex justify-between text-xs font-bold uppercase tracking-wide text-gray-500"><span>Last 28 days</span><Link href="/insights" className="normal-case tracking-normal text-sm text-emerald-700 dark:text-emerald-400 hover:underline">See full Insights →</Link></p>
          <section className="grid sm:grid-cols-3 gap-3" aria-label="Last 28 days">
            {stats.map(({ label, value, sub, Icon }) => (
              <div key={label} className={`${card} p-4`}>
                <p className="text-[11px] font-bold uppercase tracking-wide text-gray-500 flex items-center gap-1.5"><Icon className="w-3.5 h-3.5" aria-hidden="true" /> {label}</p>
                <p className="text-2xl font-bold text-gray-900 dark:text-white mt-1">{value.toLocaleString("en-GB")}</p>
                <p className="text-xs text-gray-500">{sub}{label !== "Fans on your list" ? " · last 28 days" : ""}</p>
              </div>
            ))}
          </section>

          {(topLinks.length > 0 || topSources.length > 0) && (
            <section className="grid sm:grid-cols-2 gap-3">
              {[{ t: "Top links", rows: topLinks }, { t: "Where visitors come from", rows: topSources }].map(({ t, rows }) => (
                <div key={t} className={`${card} p-4`}>
                  <p className="font-bold text-gray-900 dark:text-white">{t}</p>
                  <ul className="mt-2 space-y-1.5 text-sm">
                    {rows.length === 0 ? <li className="text-gray-500">No data yet.</li> : rows.map(([k, n]) => (
                      <li key={k} className="flex justify-between gap-3"><span className="truncate text-gray-700 dark:text-gray-300">{k}</span><b className="text-gray-900 dark:text-white">{n}</b></li>
                    ))}
                  </ul>
                </div>
              ))}
            </section>
          )}

          {!ent.features.link_ai && (
            <Link href="/pro" className={`${card} p-4 flex items-start gap-3 hover:border-emerald-400`}>
              <Sparkles className="w-5 h-5 text-emerald-600 flex-none mt-0.5" aria-hidden="true" />
              <span className="text-sm text-gray-700 dark:text-gray-300"><b className="text-gray-900 dark:text-white">Let fans ask your AI.</b> With GRID Pro, an AI answers questions about your fees, shows and music on your page, then sends people to book or buy. Pro also removes the &ldquo;Made with GRID&rdquo; badge. <span className="font-bold text-emerald-700 dark:text-emerald-400">See Pro →</span></span>
            </Link>
          )}

          <LinkEditor
            username={username}
            origin={origin}
            initialPage={(page as LinkPage | null) ?? DEFAULT_PAGE(user.id)}
            initialItems={(items ?? []) as LinkItem[]}
            canAi={!!ent.features.link_ai}
            canExport={!!ent.features.fan_email_export}
            fans={fans ?? 0}
          />
        </main>
      </div>
    </div>
  );
}
