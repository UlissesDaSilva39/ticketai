import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertTriangle, Disc3, FileMusic, Plus, ShieldCheck } from "lucide-react";
import { createAdminClient } from "@/lib/supabase/admin";
import { Sidebar } from "@/components/sidebar/Sidebar";
import { showIsrc, showIswc, STATUS, type AssetKind } from "@/lib/rights/core";
import { currentUser } from "@/lib/rights/server";

export const dynamic = "force-dynamic";
export const metadata = { title: "Rights | GRID" };

type Row = { id: string; title: string; iswc?: string | null; isrc?: string | null; artist_name?: string | null; status: string; disputed: boolean; owner_id: string; created_at: string };
const TONE = { gray: "bg-gray-100 text-gray-700 dark:bg-zinc-800 dark:text-gray-300", amber: "bg-amber-50 text-amber-900 dark:bg-amber-900/30 dark:text-amber-200", emerald: "bg-emerald-50 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300", red: "bg-red-50 text-red-800 dark:bg-red-900/30 dark:text-red-300" };

function List({ kind, rows, empty }: { kind: AssetKind; rows: Row[]; empty: string }) {
return rows.length === 0 ? <p className="text-sm text-gray-500 py-4">{empty}</p> : (
  <ul className="divide-y divide-gray-100 dark:divide-gray-800">
    {rows.map((r) => {
      const st = STATUS[r.status] ?? STATUS.draft;
      const code = kind === "work" ? (r.iswc ? showIswc(r.iswc) : null) : r.isrc ? showIsrc(r.isrc) : null;
      return (
        <li key={r.id} className="py-3 flex items-center gap-3">
          <div className="flex-1 min-w-0">
            <Link href={`/rights/${kind}/${r.id}`} className="font-bold text-gray-900 dark:text-white hover:text-emerald-700">{r.title}</Link>
            <p className="text-xs text-gray-500">{[r.artist_name, code].filter(Boolean).join(" · ") || "No code yet"}</p>
          </div>
          {r.disputed && <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold bg-red-50 text-red-800 dark:bg-red-900/30 dark:text-red-300"><AlertTriangle className="w-3 h-3" aria-hidden="true" />Disputed</span>}
          <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${TONE[st.tone]}`}>{r.status === "verified" ? <><ShieldCheck className="inline w-3 h-3 -mt-0.5" aria-hidden="true" /> Verified</> : st.label.split(":")[0]}</span>
        </li>
      );
    })}
  </ul>
);
}

export default async function RightsPage() {
  const user = await currentUser();
  if (!user) redirect("/login?redirect=/rights");
  const admin = createAdminClient();
  const [works, recs, shared] = await Promise.all([
    admin.from("rights_works").select("id, title, iswc, status, disputed, owner_id, created_at").eq("owner_id", user.id).order("created_at", { ascending: false }).limit(500),
    admin.from("rights_recordings").select("id, title, isrc, artist_name, status, disputed, owner_id, created_at").eq("owner_id", user.id).order("created_at", { ascending: false }).limit(500),
    admin.from("rights_shares").select("asset_type, asset_id, share_pct, role").eq("member_id", user.id).limit(500),
  ]);
  const ready = !works.error;
  const others = (shared.data ?? []);
  const sharedWorks = others.filter((s) => s.asset_type === "work").map((s) => s.asset_id);
  const sharedRecs = others.filter((s) => s.asset_type === "recording").map((s) => s.asset_id);
  const [sw, sr] = await Promise.all([
    sharedWorks.length ? admin.from("rights_works").select("id, title, iswc, status, disputed, owner_id, created_at").in("id", sharedWorks).neq("owner_id", user.id) : Promise.resolve({ data: [] }),
    sharedRecs.length ? admin.from("rights_recordings").select("id, title, isrc, artist_name, status, disputed, owner_id, created_at").in("id", sharedRecs).neq("owner_id", user.id) : Promise.resolve({ data: [] }),
  ]);
  const card = "rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900";


  return (
    <div className="bg-gray-50 dark:bg-gray-950 min-h-screen">
      <div className="mx-auto max-w-[1400px] px-6 py-6 grid grid-cols-12 gap-6">
        <nav aria-label="Your library" className="col-span-12 lg:col-span-3 hidden lg:block"><Sidebar /></nav>
        <main className="col-span-12 lg:col-span-9 space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="text-4xl font-bold uppercase" style={{ fontFamily: "var(--font-antonio)" }}>Rights</h1>
              <p className="text-sm text-gray-600 dark:text-gray-400 max-w-2xl">Who owns your music. A <b>song</b> (the words and melody) and a <b>recording</b> of it (the master) are owned separately, so each has its own splits. Add evidence and GRID checks it before anything shows as verified.</p>
            </div>
            <div className="flex gap-2">
              <Link href="/rights/new?kind=work" className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white"><Plus className="w-4 h-4" aria-hidden="true" />Register a song</Link>
              <Link href="/rights/new?kind=recording" className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-bold border border-emerald-600 text-emerald-700 dark:text-emerald-400"><Plus className="w-4 h-4" aria-hidden="true" />Register a recording</Link>
            </div>
          </div>
          {!ready ? <p className={`${card} p-6 text-sm text-gray-600`}>Rights are being switched on. Please check back soon.</p> : (
            <>
              <section className={`${card} px-5 pt-4`} aria-labelledby="w-h"><h2 id="w-h" className="font-bold flex items-center gap-2"><FileMusic className="w-5 h-5 text-emerald-600" aria-hidden="true" />Songs (works)</h2><List kind="work" rows={(works.data ?? []) as Row[]} empty="No songs yet. Register one to record who wrote it and their splits." /></section>
              <section className={`${card} px-5 pt-4`} aria-labelledby="r-h"><h2 id="r-h" className="font-bold flex items-center gap-2"><Disc3 className="w-5 h-5 text-emerald-600" aria-hidden="true" />Recordings (masters)</h2><List kind="recording" rows={(recs.data ?? []) as Row[]} empty="No recordings yet. Register one to record who owns the master." /></section>
              {((sw.data ?? []).length > 0 || (sr.data ?? []).length > 0) && (
                <section className={`${card} px-5 pt-4`} aria-labelledby="s-h">
                  <h2 id="s-h" className="font-bold">Shared with you</h2>
                  <p className="text-xs text-gray-500">Records other members registered that list you.</p>
                  <List kind="work" rows={(sw.data ?? []) as Row[]} empty="" />
                  <List kind="recording" rows={(sr.data ?? []) as Row[]} empty="" />
                </section>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
