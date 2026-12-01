"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, BadgeCheck, Check, Flag, Link2, Lock, LogOut, MessageCircle, Pin, Share2, Trash2, UserPlus, Users } from "lucide-react";
import { GroupAvatar, ago, shadeFor } from "@/components/groups/GroupCard";
import PromoteButton from "@/components/promote/PromoteButton";
import { GROUP_CATEGORIES, POST_KINDS, compact, isPostKind, type Group, type GroupCategory, type PostKind, type Viewer } from "@/lib/groups/catalog";

type Person = { id: string; name: string; username: string | null; avatar: string | null; city: string | null };
type Post = { id: string; kind: string; body: string; link_url: string | null; pinned: boolean; reply_count: number; created_at: string; author: Person | null; canDelete: boolean };
type Reply = { id: string; body: string; created_at: string; author: Person | null; canDelete: boolean };
type Data = {
  group: Group;
  viewer: Viewer & { mod: boolean; readable: boolean; isOwner: boolean };
  posts: Post[];
  more: boolean;
  preview: boolean;
  faces: Person[];
  pendingCount: number;
};
type Tab = "discussion" | "members" | "about" | "manage";

const field = "w-full px-3 py-2.5 rounded-xl border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500";
const card = "bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800";
const KIND_STYLE: Record<string, string> = {
  discussion: "bg-gray-100 dark:bg-zinc-800 text-gray-700 dark:text-gray-300",
  collab: "bg-emerald-50 dark:bg-emerald-900/30 text-emerald-800 dark:text-emerald-300",
  feedback: "bg-teal-50 dark:bg-teal-900/30 text-teal-800 dark:text-teal-300",
  gig: "bg-zinc-900 text-white dark:bg-white dark:text-zinc-900",
};

async function post(url: string, body: unknown) {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const d = await r.json().catch(() => ({}));
  return { ok: r.ok, status: r.status, d };
}

const SIZES = { 7: "w-7 h-7", 8: "w-8 h-8", 9: "w-9 h-9" } as const;
function Avatar({ p, size = 9 }: { p: Person | null; size?: keyof typeof SIZES }) {
  const cls = `${SIZES[size]} rounded-full flex-none`;
  // eslint-disable-next-line @next/next/no-img-element
  if (p?.avatar) return <img src={p.avatar} alt="" className={`${cls} object-cover`} />;
  return <span aria-hidden="true" className={`${cls} grid place-items-center bg-emerald-700 text-white text-sm font-bold`}>{(p?.name ?? "G")[0].toUpperCase()}</span>;
}
const personHref = (p: Person | null) => (p?.username ? `/u/${p.username}` : null);
function Name({ p }: { p: Person | null }) {
  const href = personHref(p);
  return href ? <Link href={href} className="font-semibold text-gray-900 dark:text-white hover:underline">{p!.name}</Link> : <span className="font-semibold text-gray-900 dark:text-white">{p?.name ?? "GRID member"}</span>;
}

export default function GroupView({ slug }: { slug: string }) {
  const router = useRouter();
  const sp = useSearchParams();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<Tab>((["members", "about", "manage"].includes(sp.get("tab") ?? "") ? sp.get("tab") : "discussion") as Tab);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState(sp.get("welcome") === "1" ? "Welcome! Say hello and tell members what you're working on." : "");
  const [copied, setCopied] = useState(false);
  const v0Pending = useRef(false);

  const load = useCallback(async () => {
    const r = await fetch(`/api/groups/${slug}`, { cache: "no-store" });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) setError(d.error ?? "This group couldn't be loaded.");
    else setData(d);
  }, [slug]);
  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);

  const login = () => router.push(`/login?redirect=${encodeURIComponent(`/groups/${slug}`)}`);

  async function membership(action: string, userId?: string) {
    if (!data?.viewer.signedIn) return login();
    if (action === "leave" && data.viewer.status === "active" && !confirm(`Leave ${data.group.name}?`)) return;
    v0Pending.current = data.viewer.status === "pending";
    setBusy(true);
    const { ok, d } = await post(`/api/groups/${slug}/membership`, { action, userId });
    setBusy(false);
    if (!ok) return setToast(d.error ?? "Something went wrong.");
    if (action === "join") setToast(d.status === "pending" ? "Request sent. You'll get a notification when an admin approves it." : "You joined! Introduce yourself below.");
    if (action === "leave") setToast(v0Pending.current ? "Request cancelled." : "You left the group.");
    await load();
  }

  async function share() {
    const url = `${window.location.origin}/groups/${slug}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: data?.group.name, text: `Join ${data?.group.name} on GRID`, url });
        return;
      } catch {
        /* cancelled: fall back to copy */
      }
    }
    await navigator.clipboard?.writeText(url).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-zinc-950 grid place-items-center p-6 text-center">
        <div>
          <p className="text-lg font-bold text-gray-900 dark:text-white">{error}</p>
          <Link href="/groups" className="mt-3 inline-block font-bold text-emerald-700 dark:text-emerald-400 hover:underline">Browse groups →</Link>
        </div>
      </div>
    );
  }
  if (!data) return <div className="min-h-screen bg-gray-50 dark:bg-zinc-950" aria-busy="true" />;

  const { group: g, viewer: v } = data;
  // A Manage link opened by someone who can't manage shows the discussion instead of an empty page.
  const shown: Tab = tab === "manage" && !v.mod ? "discussion" : tab;
  const tabs: { id: Tab; label: string; badge?: number }[] = [
    { id: "discussion", label: "Discussion" },
    { id: "members", label: "Members" },
    { id: "about", label: "About" },
    ...(v.mod ? [{ id: "manage" as Tab, label: "Manage", badge: data.pendingCount }] : []),
  ];

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-zinc-950">
      <div className={`h-32 sm:h-44 bg-gradient-to-br ${shadeFor(g.slug)}`} />
      <div className="max-w-5xl mx-auto px-4 -mt-12">
        <Link href="/groups" className="inline-flex items-center gap-1 text-sm font-semibold text-white/90 hover:text-white -mt-16 mb-10 relative"><ArrowLeft className="w-4 h-4" aria-hidden="true" /> All groups</Link>
        <section className={`${card} p-5 sm:p-6 shadow-sm`}>
          <div className="flex flex-col sm:flex-row gap-4 sm:items-end">
            <div className="-mt-14"><GroupAvatar group={g} size="lg" /></div>
            <div className="flex-1 min-w-0">
              <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 dark:text-white flex flex-wrap items-center gap-2">
                {g.name}
                {g.official && <BadgeCheck className="w-6 h-6 text-emerald-600" aria-label="GRID official group" />}
              </h1>
              <p className="text-sm text-gray-500 mt-1 flex flex-wrap items-center gap-x-2">
                <span className="inline-flex items-center gap-1">{g.visibility === "private" ? <><Lock className="w-3.5 h-3.5" aria-hidden="true" /> Private group</> : "Public group"}</span>
                <span>· {GROUP_CATEGORIES[g.category]}</span>
                {g.city && <span>· {g.city}</span>}
                <span>· {compact(g.member_count)} {g.member_count === 1 ? "member" : "members"}</span>
              </p>
              {data.faces.length > 0 && (
                <div className="flex -space-x-2 mt-3" aria-label="Some members">
                  {data.faces.map((p) => <span key={p.id} className="ring-2 ring-white dark:ring-zinc-900 rounded-full"><Avatar p={p} size={8} /></span>)}
                </div>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {v.status === "active" ? (
                <>
                  <span className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full text-sm font-bold bg-emerald-50 dark:bg-emerald-900/30 text-emerald-800 dark:text-emerald-300"><Check className="w-4 h-4" aria-hidden="true" /> {v.role === "owner" ? "Owner" : v.role === "admin" ? "Admin" : "Joined"}</span>
                  {v.role !== "owner" && (
                    <button type="button" disabled={busy} onClick={() => membership("leave")} className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full text-sm font-bold border border-gray-300 dark:border-zinc-700 text-gray-700 dark:text-gray-300 hover:border-red-500 hover:text-red-600 disabled:opacity-60">
                      <LogOut className="w-4 h-4" aria-hidden="true" /> Leave group
                    </button>
                  )}
                </>
              ) : v.status === "pending" ? (
                <button type="button" disabled={busy} onClick={() => membership("leave")} className="px-4 py-2.5 rounded-full text-sm font-bold border border-gray-300 dark:border-zinc-700 text-gray-700 dark:text-gray-300">Requested · Cancel</button>
              ) : (
                <button type="button" disabled={busy} onClick={() => membership("join")} className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60">
                  <UserPlus className="w-4 h-4" aria-hidden="true" /> {g.visibility === "private" ? "Ask to join" : "Join group"}
                </button>
              )}
              <button type="button" onClick={share} className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full text-sm font-bold border border-emerald-600 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-900/20">
                {copied ? <><Link2 className="w-4 h-4" aria-hidden="true" /> Link copied</> : <><Share2 className="w-4 h-4" aria-hidden="true" /> Invite</>}
              </button>
              {v.isOwner && <PromoteButton kind="group" refId={g.id} label="Boost group" className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700 transition-colors" />}
            </div>
          </div>
          <nav className="mt-5 -mb-1 flex gap-1 overflow-x-auto border-t border-gray-100 dark:border-zinc-800 pt-3" aria-label="Group sections">
            {tabs.map((t) => (
              <button key={t.id} type="button" onClick={() => setTab(t.id)} aria-current={shown === t.id ? "page" : undefined} className={`flex-none px-4 py-2 rounded-full text-sm font-semibold ${shown === t.id ? "bg-emerald-600 text-white" : "text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-zinc-800"}`}>
                {t.label}
                {!!t.badge && <span className="ml-1.5 inline-grid place-items-center min-w-5 h-5 px-1 rounded-full text-[11px] bg-red-600 text-white">{t.badge}</span>}
              </button>
            ))}
          </nav>
        </section>

        {sp.get("welcome") === "1" && v.isOwner && g.post_count === 0 && (
          <section aria-labelledby="ws-h" className="mt-4 rounded-2xl border border-emerald-200 dark:border-emerald-900 bg-white dark:bg-zinc-900 p-5 shadow-sm">
            <h2 id="ws-h" className="font-bold text-gray-900 dark:text-white">Your group is live! 3 steps to get it going</h2>
            <ol className="mt-3 grid sm:grid-cols-3 gap-3 text-sm">
              <li className="rounded-xl bg-emerald-50 dark:bg-emerald-900/20 p-3">
                <p className="font-bold text-emerald-900 dark:text-emerald-200">1. Invite your people</p>
                <p className="text-emerald-900/80 dark:text-emerald-200/80 mt-0.5">Groups with 10+ members early stay active.</p>
                <button type="button" onClick={share} className="mt-2 inline-flex items-center gap-1 font-bold text-emerald-800 dark:text-emerald-300 hover:underline"><Share2 className="w-4 h-4" aria-hidden="true" /> {copied ? "Link copied" : "Copy invite link"}</button>
              </li>
              <li className="rounded-xl bg-emerald-50 dark:bg-emerald-900/20 p-3">
                <p className="font-bold text-emerald-900 dark:text-emerald-200">2. Write a welcome post</p>
                <p className="text-emerald-900/80 dark:text-emerald-200/80 mt-0.5">Say who it&apos;s for and ask people to introduce themselves.</p>
                <button type="button" onClick={() => { setTab("discussion"); setTimeout(() => document.getElementById("gp-body")?.focus(), 50); }} className="mt-2 inline-flex items-center gap-1 font-bold text-emerald-800 dark:text-emerald-300 hover:underline"><MessageCircle className="w-4 h-4" aria-hidden="true" /> Write it now</button>
              </li>
              <li className="rounded-xl bg-emerald-50 dark:bg-emerald-900/20 p-3">
                <p className="font-bold text-emerald-900 dark:text-emerald-200">3. Get discovered</p>
                <p className="text-emerald-900/80 dark:text-emerald-200/80 mt-0.5">Boost puts your group first in Discover.</p>
                <div className="mt-2"><PromoteButton kind="group" refId={g.id} label="Boost from £2.99" /></div>
              </li>
            </ol>
          </section>
        )}

        {toast && (
          <p role="status" className="mt-4 rounded-xl bg-emerald-50 dark:bg-emerald-900/30 text-emerald-900 dark:text-emerald-200 p-3 text-sm flex justify-between gap-3">
            {toast}
            <button type="button" onClick={() => setToast("")} className="font-bold" aria-label="Dismiss">×</button>
          </p>
        )}

        <div className="py-6 grid gap-6 lg:grid-cols-[1fr_300px]">
          <div className="min-w-0 space-y-4">
            {shown === "discussion" && <Discussion data={data} slug={slug} reload={load} onJoin={() => membership("join")} />}
            {shown === "members" && <Members slug={slug} viewer={v} signedIn={v.signedIn} onAct={membership} busy={busy} />}
            {shown === "about" && <About g={g} />}
            {shown === "manage" && v.mod && <Manage data={data} slug={slug} reload={load} onAct={membership} />}
          </div>
          <aside className="space-y-4">
            <div className={`${card} p-5`}>
              <h2 className="font-bold text-gray-900 dark:text-white">About</h2>
              <p className="text-sm text-gray-600 dark:text-gray-400 mt-2 whitespace-pre-line">{g.description}</p>
              <p className="text-xs text-gray-500 mt-3">{g.post_count} posts · created {new Date(g.created_at).toLocaleDateString("en-GB", { month: "short", year: "numeric" })}</p>
            </div>
            {g.rules && (
              <div className={`${card} p-5`}>
                <h2 className="font-bold text-gray-900 dark:text-white">Group rules</h2>
                <p className="text-sm text-gray-600 dark:text-gray-400 mt-2 whitespace-pre-line">{g.rules}</p>
              </div>
            )}
            <div className="rounded-2xl bg-zinc-900 text-white p-5">
              <p className="font-bold">Found someone to work with?</p>
              <p className="text-sm text-white/70 mt-1">Book them through GRID Services. Your payment is held safely until the work is done.</p>
              <Link href="/services" className="mt-3 inline-block px-4 py-2 rounded-full text-sm font-bold bg-white text-zinc-900 hover:bg-emerald-50">Browse services</Link>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}

/* ---------------- Discussion ---------------- */

function Discussion({ data, slug, reload, onJoin }: { data: Data; slug: string; reload: () => Promise<void>; onJoin: () => void }) {
  const { viewer: v, group: g } = data;
  const [kind, setKind] = useState<PostKind>("discussion");
  const [body, setBody] = useState("");
  const [link, setLink] = useState("");
  const [showLink, setShowLink] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [filter, setFilter] = useState<PostKind | "">("");
  const [extra, setExtra] = useState<{ key: string; posts: Post[]; more: boolean } | null>(null);

  // A filtered list comes from the server; the unfiltered first page comes with the group.
  useEffect(() => {
    if (!filter) return;
    let live = true;
    fetch(`/api/groups/${slug}/posts?kind=${filter}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => live && setExtra({ key: filter, posts: d.posts ?? [], more: !!d.more }))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [filter, slug]);

  const base = filter ? (extra?.key === filter ? extra.posts : null) : [...data.posts, ...(extra?.key === "" ? extra.posts : [])];
  const more = filter ? !!(extra?.key === filter && extra.more) : extra?.key === "" ? extra.more : data.more;

  async function loadMore() {
    const list = base ?? [];
    const last = [...list].reverse().find((p) => !p.pinned) ?? list[list.length - 1];
    if (!last) return;
    const r = await fetch(`/api/groups/${slug}/posts?before=${encodeURIComponent(last.created_at)}${filter ? `&kind=${filter}` : ""}`, { cache: "no-store" });
    const d = await r.json().catch(() => ({}));
    const prev = extra?.key === (filter || "") ? extra.posts : [];
    setExtra({ key: filter || "", posts: [...prev, ...(d.posts ?? [])], more: !!d.more });
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    const { ok, d } = await post(`/api/groups/${slug}/posts`, { kind, body, link: showLink ? link : "" });
    setBusy(false);
    if (!ok) return setErr(d.error ?? "Couldn't post. Please try again.");
    setBody("");
    setLink("");
    setShowLink(false);
    setExtra(null);
    setFilter("");
    await reload();
  }

  if (!v.readable) {
    return (
      <div className={`${card} p-8 text-center`}>
        <Lock className="w-8 h-8 mx-auto text-emerald-600" aria-hidden="true" />
        <p className="font-bold text-gray-900 dark:text-white mt-3">This is a private group</p>
        <p className="text-sm text-gray-500 mt-1">Only members can see posts. {v.status === "pending" ? "Your request is waiting for an admin." : "Ask to join and an admin will review your request."}</p>
        {v.status === "none" && <button type="button" onClick={onJoin} className="mt-4 px-5 py-2.5 rounded-full font-bold text-white bg-emerald-600 hover:bg-emerald-700">Ask to join</button>}
      </div>
    );
  }

  return (
    <>
      {v.status === "active" ? (
        <form onSubmit={submit} className={`${card} p-4 space-y-3`}>
          <div className="flex gap-2 overflow-x-auto" role="radiogroup" aria-label="Post type">
            {(Object.keys(POST_KINDS) as PostKind[]).map((k) => (
              <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => setKind(k)} title={POST_KINDS[k].hint} className={`flex-none px-3 py-1.5 rounded-full text-xs font-bold border ${kind === k ? "bg-emerald-600 border-emerald-600 text-white" : "border-gray-200 dark:border-zinc-700 text-gray-600 dark:text-gray-300"}`}>
                {POST_KINDS[k].label}
              </button>
            ))}
          </div>
          <label htmlFor="gp-body" className="sr-only">Write a post</label>
          <textarea id="gp-body" value={body} onChange={(e) => setBody(e.target.value)} rows={3} maxLength={3000} placeholder={kind === "gig" ? "What's the gig? Date, city, fee…" : kind === "feedback" ? "What should people listen for? Add the link below." : kind === "collab" ? "Who are you looking for, and for what?" : `Share something with ${g.name}…`} className={field} />
          {showLink && <input aria-label="Link" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://… (SoundCloud, YouTube, Dropbox, a GRID page)" className={field} />}
          {err && <p role="alert" className="text-sm text-red-700 dark:text-red-400">{err}</p>}
          <div className="flex items-center justify-between gap-2">
            <button type="button" onClick={() => setShowLink((s) => !s)} className="inline-flex items-center gap-1 text-sm font-semibold text-emerald-700 dark:text-emerald-400"><Link2 className="w-4 h-4" aria-hidden="true" /> {showLink ? "Remove link" : "Add a link"}</button>
            <button type="submit" disabled={busy || body.trim().length < 2} className="px-5 py-2 rounded-full font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50">{busy ? "Posting…" : "Post"}</button>
          </div>
        </form>
      ) : v.signedIn && v.status === "none" ? (
        <div className={`${card} p-4 flex flex-col sm:flex-row sm:items-center gap-3 justify-between`}>
          <p className="text-sm text-gray-700 dark:text-gray-300">Join to post, reply and get notified about new gigs and collabs.</p>
          <button type="button" onClick={onJoin} className="px-5 py-2 rounded-full font-bold text-white bg-emerald-600 hover:bg-emerald-700">Join group</button>
        </div>
      ) : null}

      {!data.preview && (
        <div className="flex gap-2 overflow-x-auto" aria-label="Filter posts">
          {[["", "All posts"] as const, ...(Object.keys(POST_KINDS) as PostKind[]).map((k) => [k, POST_KINDS[k].label] as const)].map(([id, l]) => (
            <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(isPostKind(id) ? id : "")} className={`flex-none px-3 py-1.5 rounded-full text-xs font-semibold border ${filter === id ? "bg-zinc-900 text-white border-zinc-900 dark:bg-white dark:text-zinc-900" : "bg-white dark:bg-zinc-900 border-gray-200 dark:border-zinc-700 text-gray-600 dark:text-gray-300"}`}>{l}</button>
          ))}
        </div>
      )}

      {!base ? (
        <div className={`${card} h-40 animate-pulse`} />
      ) : base.length === 0 ? (
        <div className={`${card} p-8 text-center`}>
          <MessageCircle className="w-8 h-8 mx-auto text-emerald-600" aria-hidden="true" />
          <p className="font-bold text-gray-900 dark:text-white mt-3">{filter ? "No posts of this type yet." : "No posts yet. Start the conversation!"}</p>
        </div>
      ) : (
        <ul className="space-y-4">
          {base.map((p) => <PostItem key={p.id} p={p} slug={slug} viewer={v} onChanged={async () => { setExtra(null); await reload(); }} />)}
        </ul>
      )}

      {data.preview && (
        <div className="rounded-2xl bg-gradient-to-br from-emerald-700 to-zinc-900 text-white p-6 text-center">
          <p className="font-bold text-lg">See every post in {g.name}</p>
          <p className="text-sm text-white/80 mt-1">Join GRID free to read the full discussion, reply and join groups.</p>
          <div className="mt-4 flex justify-center gap-2">
            <Link href={`/signup?redirect=${encodeURIComponent(`/groups/${slug}`)}`} className="px-5 py-2.5 rounded-full font-bold bg-white text-emerald-800 hover:bg-emerald-50">Join GRID free</Link>
            <Link href={`/login?redirect=${encodeURIComponent(`/groups/${slug}`)}`} className="px-5 py-2.5 rounded-full font-bold border border-white/60 hover:bg-white/10">Log in</Link>
          </div>
        </div>
      )}
      {more && <button type="button" onClick={loadMore} className="w-full py-3 rounded-full font-bold border border-gray-300 dark:border-zinc-700 text-gray-700 dark:text-gray-300 hover:border-emerald-500">Show older posts</button>}
    </>
  );
}

function PostItem({ p, slug, viewer, onChanged }: { p: Post; slug: string; viewer: Data["viewer"]; onChanged: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [replies, setReplies] = useState<Reply[] | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [count, setCount] = useState(p.reply_count);
  const url = `/api/groups/${slug}/posts/${p.id}`;

  async function loadReplies() {
    const r = await fetch(url, { cache: "no-store" });
    const d = await r.json().catch(() => ({}));
    setReplies(d.replies ?? []);
    if (Array.isArray(d.replies)) setCount(d.replies.length);
  }
  async function toggle() {
    if (!viewer.signedIn) return setNote("Log in to read replies.");
    setOpen((o) => !o);
    if (!replies) await loadReplies();
  }
  async function act(action: string, extra: Record<string, unknown> = {}) {
    setBusy(true);
    const { ok, d } = await post(url, { action, ...extra });
    setBusy(false);
    if (!ok) return setNote(d.error ?? "Something went wrong.");
    if (action === "reply") {
      setText("");
      await loadReplies();
    } else if (action === "delete_reply") await loadReplies();
    else if (action === "report") setNote("Thanks. GRID's team will review this post.");
    else await onChanged();
  }

  return (
    <li id={`post-${p.id}`} className={`${card} p-4 sm:p-5 scroll-mt-24`}>
      <div className="flex items-start gap-3">
        <Avatar p={p.author} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
            <Name p={p.author} />
            <span className="text-gray-400 text-xs">{ago(p.created_at)}</span>
            <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${KIND_STYLE[p.kind] ?? KIND_STYLE.discussion}`}>{POST_KINDS[p.kind as PostKind]?.label ?? "Discussion"}</span>
            {p.pinned && <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-400"><Pin className="w-3 h-3" aria-hidden="true" /> Pinned</span>}
          </div>
          <p className="mt-2 text-gray-800 dark:text-gray-200 whitespace-pre-line break-words">{p.body}</p>
          {p.link_url && (
            <a href={p.link_url} target="_blank" rel="noopener noreferrer nofollow ugc" className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-emerald-700 dark:text-emerald-400 hover:underline break-all">
              <Link2 className="w-4 h-4 flex-none" aria-hidden="true" /> {p.link_url.replace(/^https?:\/\//, "").slice(0, 60)}
            </a>
          )}
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-semibold text-gray-500">
            <button type="button" onClick={toggle} aria-expanded={open} className="inline-flex items-center gap-1 hover:text-emerald-700"><MessageCircle className="w-4 h-4" aria-hidden="true" /> {count ? `${count} ${count === 1 ? "reply" : "replies"}` : "Reply"}</button>
            {viewer.mod && <button type="button" disabled={busy} onClick={() => act(p.pinned ? "unpin" : "pin")} className="inline-flex items-center gap-1 hover:text-emerald-700"><Pin className="w-4 h-4" aria-hidden="true" /> {p.pinned ? "Unpin" : "Pin"}</button>}
            {p.canDelete && <button type="button" disabled={busy} onClick={() => confirm("Delete this post and its replies?") && act("delete")} className="inline-flex items-center gap-1 hover:text-red-600"><Trash2 className="w-4 h-4" aria-hidden="true" /> Delete</button>}
            {viewer.signedIn && !p.canDelete && <button type="button" disabled={busy} onClick={() => { const reason = prompt("Why are you reporting this post?"); if (reason !== null) act("report", { reason }); }} className="inline-flex items-center gap-1 hover:text-red-600"><Flag className="w-4 h-4" aria-hidden="true" /> Report</button>}
          </div>
          {note && <p role="status" className="mt-2 text-xs text-emerald-800 dark:text-emerald-300">{note}</p>}
          {open && (
            <div className="mt-3 space-y-3 border-l-2 border-emerald-100 dark:border-emerald-900 pl-3">
              {!replies ? <p className="text-xs text-gray-500">Loading…</p> : replies.map((r) => (
                <div key={r.id} className="flex items-start gap-2">
                  <Avatar p={r.author} size={7} />
                  <div className="min-w-0 flex-1 rounded-xl bg-gray-50 dark:bg-zinc-800 px-3 py-2">
                    <p className="text-xs"><Name p={r.author} /> <span className="text-gray-400">· {ago(r.created_at)}</span></p>
                    <p className="text-sm text-gray-800 dark:text-gray-200 whitespace-pre-line break-words">{r.body}</p>
                    {r.canDelete && <button type="button" onClick={() => confirm("Delete this reply?") && act("delete_reply", { replyId: r.id })} className="text-[11px] font-semibold text-gray-500 hover:text-red-600">Delete</button>}
                  </div>
                </div>
              ))}
              {viewer.status === "active" ? (
                <form onSubmit={(e) => { e.preventDefault(); if (text.trim()) act("reply", { body: text }); }} className="flex gap-2">
                  <label htmlFor={`r-${p.id}`} className="sr-only">Write a reply</label>
                  <input id={`r-${p.id}`} value={text} onChange={(e) => setText(e.target.value)} maxLength={1500} placeholder="Write a reply…" className={`${field} py-2`} />
                  <button type="submit" disabled={busy || !text.trim()} className="px-4 rounded-full font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50">Reply</button>
                </form>
              ) : (
                <p className="text-xs text-gray-500">Join the group to reply.</p>
              )}
            </div>
          )}
        </div>
      </div>
    </li>
  );
}

/* ---------------- Members ---------------- */

type Member = Person & { role: string; status: string; joined: string };

function useMembers(slug: string, signedIn: boolean) {
  const [m, setM] = useState<{ members: Member[]; pending: Member[]; banned: Member[] } | null>(null);
  const [err, setErr] = useState("");
  const load = useCallback(async () => {
    if (!signedIn) return setErr("Log in to see who's in this group.");
    const r = await fetch(`/api/groups/${slug}/members`, { cache: "no-store" });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) setErr(d.error ?? "Couldn't load members.");
    else setM(d);
  }, [slug, signedIn]);
  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);
  return { m, err, load };
}

function Members({ slug, viewer, signedIn, onAct, busy }: { slug: string; viewer: Data["viewer"]; signedIn: boolean; onAct: (a: string, id?: string) => Promise<void>; busy: boolean }) {
  const { m, err, load } = useMembers(slug, signedIn);
  const ownerish = viewer.role === "owner" || viewer.siteAdmin;
  const run = async (a: string, id: string) => {
    if ((a === "remove" || a === "ban") && !confirm(a === "ban" ? "Ban this member? They won't be able to rejoin." : "Remove this member?")) return;
    await onAct(a, id);
    await load();
  };
  if (err) return <p className={`${card} p-6 text-sm text-gray-600 dark:text-gray-400`}>{err}</p>;
  if (!m) return <div className={`${card} h-40 animate-pulse`} />;
  return (
    <section className={card} aria-labelledby="mem-h">
      <h2 id="mem-h" className="px-5 pt-5 font-bold text-gray-900 dark:text-white flex items-center gap-2"><Users className="w-5 h-5 text-emerald-600" aria-hidden="true" /> {m.members.length} {m.members.length === 1 ? "member" : "members"}</h2>
      <ul className="divide-y divide-gray-100 dark:divide-zinc-800 mt-3">
        {m.members.map((p) => (
          <li key={p.id} className="px-5 py-3 flex items-center gap-3">
            <Avatar p={p} />
            <div className="min-w-0 flex-1">
              <p className="text-sm"><Name p={p} /> {p.role !== "member" && <span className="ml-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-900/30 text-emerald-800 dark:text-emerald-300">{p.role === "owner" ? "Owner" : "Admin"}</span>}</p>
              <p className="text-xs text-gray-500">{p.city ? `${p.city} · ` : ""}joined {new Date(p.joined).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</p>
            </div>
            {viewer.mod && p.role !== "owner" && p.id !== undefined && (p.role === "member" || ownerish) && (
              <div className="flex flex-wrap gap-1 justify-end text-xs font-semibold">
                {ownerish && <button type="button" disabled={busy} onClick={() => run(p.role === "admin" ? "demote" : "promote", p.id)} className="px-2.5 py-1 rounded-full border border-gray-300 dark:border-zinc-700 hover:border-emerald-500">{p.role === "admin" ? "Remove admin" : "Make admin"}</button>}
                <button type="button" disabled={busy} onClick={() => run("remove", p.id)} className="px-2.5 py-1 rounded-full border border-gray-300 dark:border-zinc-700 hover:border-red-500 hover:text-red-600">Remove</button>
                <button type="button" disabled={busy} onClick={() => run("ban", p.id)} className="px-2.5 py-1 rounded-full text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30">Ban</button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

/* ---------------- About ---------------- */

function About({ g }: { g: Group }) {
  return (
    <section className={`${card} p-5 sm:p-6 space-y-4`}>
      <div>
        <h2 className="font-bold text-gray-900 dark:text-white">About this group</h2>
        <p className="text-gray-700 dark:text-gray-300 mt-2 whitespace-pre-line">{g.description}</p>
      </div>
      <dl className="grid sm:grid-cols-2 gap-3 text-sm">
        <div><dt className="text-gray-500">Who it&apos;s for</dt><dd className="font-semibold text-gray-900 dark:text-white">{GROUP_CATEGORIES[g.category]}</dd></div>
        <div><dt className="text-gray-500">Privacy</dt><dd className="font-semibold text-gray-900 dark:text-white">{g.visibility === "private" ? "Private: admins approve members" : "Public: anyone can read posts"}</dd></div>
        {g.city && <div><dt className="text-gray-500">City</dt><dd className="font-semibold text-gray-900 dark:text-white">{g.city}</dd></div>}
        <div><dt className="text-gray-500">Run by</dt><dd className="font-semibold text-gray-900 dark:text-white">{g.official ? "GRID" : "Members"}</dd></div>
      </dl>
      <div>
        <h3 className="font-bold text-gray-900 dark:text-white">Rules</h3>
        <p className="text-gray-700 dark:text-gray-300 mt-1 whitespace-pre-line">{g.rules || "Be kind and respectful. No spam. GRID's Terms apply."}</p>
      </div>
      <p className="text-xs text-gray-500">See something wrong? Use “Report” on a post, or <Link href="/contact" className="underline">contact GRID</Link>.</p>
    </section>
  );
}

/* ---------------- Manage ---------------- */

function Manage({ data, slug, reload, onAct }: { data: Data; slug: string; reload: () => Promise<void>; onAct: (a: string, id?: string) => Promise<void> }) {
  const router = useRouter();
  const g = data.group;
  const { m, load } = useMembers(slug, true);
  const [f, setF] = useState({ description: g.description, rules: g.rules, city: g.city ?? "", visibility: g.visibility, category: g.category });
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const r = await fetch(`/api/groups/${slug}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(f) });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    setMsg(r.ok ? "Saved." : d.error ?? "Couldn't save.");
    if (r.ok) await reload();
  }
  async function remove() {
    if (!confirm(`Delete ${g.name}? All posts and members will be removed. This can't be undone.`)) return;
    const r = await fetch(`/api/groups/${slug}`, { method: "DELETE" });
    if (r.ok) router.push("/groups");
    else setMsg("Couldn't delete the group.");
  }
  const decide = async (a: string, id: string) => {
    await onAct(a, id);
    await load();
  };

  return (
    <div className="space-y-4">
      <section className={`${card} p-5`} aria-labelledby="req-h">
        <h2 id="req-h" className="font-bold text-gray-900 dark:text-white">Join requests</h2>
        {!m ? <p className="text-sm text-gray-500 mt-2">Loading…</p> : m.pending.length === 0 ? <p className="text-sm text-gray-500 mt-2">No requests waiting.</p> : (
          <ul className="mt-3 space-y-3">
            {m.pending.map((p) => (
              <li key={p.id} className="flex items-center gap-3">
                <Avatar p={p} />
                <p className="flex-1 text-sm"><Name p={p} /><span className="block text-xs text-gray-500">asked {ago(p.joined)}</span></p>
                <button type="button" onClick={() => decide("approve", p.id)} className="px-3 py-1.5 rounded-full text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700">Approve</button>
                <button type="button" onClick={() => decide("decline", p.id)} className="px-3 py-1.5 rounded-full text-xs font-bold border border-gray-300 dark:border-zinc-700">Decline</button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {m && m.banned.length > 0 && (
        <section className={`${card} p-5`} aria-labelledby="ban-h">
          <h2 id="ban-h" className="font-bold text-gray-900 dark:text-white">Banned</h2>
          <p className="text-sm text-gray-500 mt-1">Banned people can&apos;t see or join this group. Unban to let them ask again.</p>
          <ul className="mt-3 space-y-3">
            {m.banned.map((p) => (
              <li key={p.id} className="flex items-center gap-3">
                <Avatar p={p} />
                <p className="flex-1 text-sm"><Name p={p} /></p>
                <button type="button" onClick={() => confirm("Unban this person?") && decide("unban", p.id)} className="px-3 py-1.5 rounded-full text-xs font-bold border border-gray-300 dark:border-zinc-700 hover:border-emerald-500">Unban</button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <form onSubmit={save} className={`${card} p-5 space-y-3`} aria-labelledby="edit-h">
        <h2 id="edit-h" className="font-bold text-gray-900 dark:text-white">Group details</h2>
        <label className="block text-sm font-semibold text-gray-800 dark:text-gray-200">Description<textarea value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} rows={3} maxLength={500} className={`${field} mt-1 font-normal`} /></label>
        <label className="block text-sm font-semibold text-gray-800 dark:text-gray-200">Rules<textarea value={f.rules} onChange={(e) => setF({ ...f, rules: e.target.value })} rows={3} maxLength={2000} className={`${field} mt-1 font-normal`} /></label>
        <label className="block text-sm font-semibold text-gray-800 dark:text-gray-200">Who it&apos;s for
          <select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value as GroupCategory })} className={`${field} mt-1 font-normal`}>
            {(Object.keys(GROUP_CATEGORIES) as GroupCategory[]).map((c) => <option key={c} value={c}>{GROUP_CATEGORIES[c]}</option>)}
          </select>
        </label>
        <div className="grid sm:grid-cols-2 gap-3">
          <label className="block text-sm font-semibold text-gray-800 dark:text-gray-200">City<input value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} maxLength={60} className={`${field} mt-1 font-normal`} /></label>
          <label className="block text-sm font-semibold text-gray-800 dark:text-gray-200">Privacy
            <select value={f.visibility} onChange={(e) => setF({ ...f, visibility: e.target.value as Group["visibility"] })} className={`${field} mt-1 font-normal`}>
              <option value="public">Public</option>
              <option value="private">Private</option>
            </select>
          </label>
        </div>
        {f.visibility === "public" && g.visibility === "private" && data.pendingCount > 0 && <p className="text-xs text-gray-500">Making the group public lets the {data.pendingCount} people waiting straight in.</p>}
        {msg && <p role="status" className="text-sm text-emerald-800 dark:text-emerald-300">{msg}</p>}
        <button type="submit" disabled={busy} className="px-5 py-2.5 rounded-full font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60">{busy ? "Saving…" : "Save changes"}</button>
      </form>

      {data.viewer.isOwner && (
        <section className={`${card} p-5`} aria-labelledby="grow-h">
          <h2 id="grow-h" className="font-bold text-gray-900 dark:text-white">Grow your group</h2>
          <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">Boost puts your group first in Discover with a Promoted label. From £2.99 for 24 hours.</p>
          <div className="mt-3"><PromoteButton kind="group" refId={g.id} label="Boost group" /></div>
        </section>
      )}

      {(data.viewer.isOwner || data.viewer.siteAdmin) && (
        <section className="rounded-2xl border border-red-200 dark:border-red-900 p-5">
          <h2 className="font-bold text-red-700 dark:text-red-400">Delete group</h2>
          <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">Removes the group, its posts and its members for good.</p>
          <button type="button" onClick={remove} className="mt-3 px-4 py-2 rounded-full text-sm font-bold text-red-700 border border-red-300 hover:bg-red-50 dark:hover:bg-red-950/30">Delete this group</button>
        </section>
      )}
    </div>
  );
}
