"use client";

import { useCallback, useEffect, useState } from "react";
import PromoteButton from "@/components/promote/PromoteButton";
import TipButton from "@/components/coins/TipButton";
import SessionPostCard from "@/components/sessions/SessionPostCard";
import type { SessionCard } from "@/lib/live/session-cards";
import Link from "next/link";
import { Clock, Heart, Lock, MessageCircle, Rocket, Share2, Users } from "lucide-react";
import PostMenu, { Dialog, REPORT_REASONS } from "./PostMenu";
import ConsentEmbed from "@/components/consent/ConsentEmbed";
import { ctaFor, embedFor, isPublicNow, pieces, roleLabel as lookingRoleLabel, typeBadge, wantedLabel } from "@/lib/posts/kinds";
import { JUKE_GENRES } from "@/lib/juke/core";
import { gbp, ownerHref, type ShopItem } from "@/lib/posts/shop";
import { useRouter } from "next/navigation";
import { ShoppingBag, ShieldCheck } from "lucide-react";

// A genre picked from the list shows its name ("Afrobeats & Amapiano"); other tags show as #tag.
const tagLabel = (t: string) => JUKE_GENRES.find((g) => g.id === t)?.label ?? `#${t}`;

// Feed card action buttons: one shape, GRID green when active.
const ACTION = "inline-flex items-center gap-1 sm:gap-1.5 h-9 px-2.5 sm:px-3.5 rounded-full border text-sm font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500";
const ACTION_IDLE = "border-gray-200 dark:border-zinc-700 text-gray-700 dark:text-gray-300 hover:border-emerald-500 hover:text-emerald-700 hover:bg-emerald-50 dark:hover:text-emerald-400 dark:hover:bg-emerald-900/20";
const ACTION_ON = "border-emerald-500 bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400";
const ACTION_PRIMARY = "inline-flex items-center gap-1.5 h-9 px-3 sm:px-4 rounded-full text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors";
const Count = ({ n }: { n: number }) => <span className="sm:ml-0.5 min-w-5 px-1.5 rounded-full bg-black/5 dark:bg-white/10 text-xs font-bold text-center">{n}</span>;
import ShareMenu from "./ShareMenu";
import ProBadge from "@/components/ProBadge";
import { addComment, deleteComment, getComments, incrementShare, type FeedComment } from "@/app/home/actions";
import { eventDate, type SavedPost } from "@/components/grid/GridComposer";
import { initials, roleLabel } from "@/lib/hooks/useMe";

type Author = { name: string; username: string | null; avatar: string | null; role: string | null; genre: string | null; pro?: boolean; tier?: "pro" | "premium" };
type FeedPost = SavedPost & { author_type?: string | null; boosted?: boolean; edited_at?: string | null; post_type?: string | null; link_url?: string | null; cta_kind?: string | null; cta_url?: string | null; credits?: string | null; tags?: string[] | null; release_date?: string | null; poll_options?: string[] | null; poll_closes_at?: string | null; poll?: PollState; looking_roles?: string[] | null; looking_where?: string | null; looking_when?: string | null; looking_budget?: string | null; audience?: string | null; publish_at?: string | null; item_kind?: string | null; item_id?: string | null; item?: ShopItem | null; wanted_kind?: string | null; wanted_licence?: string | null; wanted_budget_pence?: number | null; wanted_by?: string | null; matches?: ShopItem[] };
type PollState = { counts: number[]; total: number; pct: number[]; mine: number | null };
type Tab = "all" | "following" | "shop";
const HIDDEN_KEY = "grid:hidden-posts";
const readHidden = (): string[] => {
  try {
    return JSON.parse(window.localStorage.getItem(HIDDEN_KEY) || "[]");
  } catch {
    return [];
  }
};

/** Turns web addresses in a post into links (text only: no HTML is ever inserted). */
function Linkified({ text }: { text: string }) {
  const parts = text.split(/(https?:\/\/[^\s<]+[^\s<.,:;"')\]!?])/g);
  return (
    <>
      {parts.map((part, i) =>
        /^https?:\/\//.test(part) ? (
          <a key={i} href={part} target="_blank" rel="noopener noreferrer nofollow ugc" className="text-emerald-700 dark:text-emerald-400 font-medium hover:underline break-all">
            {part.replace(/^https?:\/\/(www\.)?/, "").slice(0, 60)}{part.replace(/^https?:\/\/(www\.)?/, "").length > 60 ? "…" : ""}
          </a>
        ) : (
          <span key={i}>
            {pieces(part).map((p, j) =>
              p.kind === "tag" ? (
                <Link key={j} href={`/search?q=${encodeURIComponent("#" + p.text)}`} className="text-emerald-700 dark:text-emerald-400 font-semibold hover:underline">#{p.text}</Link>
              ) : p.kind === "mention" ? (
                <Link key={j} href={`/u/${encodeURIComponent(p.text.toLowerCase())}`} className="text-emerald-700 dark:text-emerald-400 font-semibold hover:underline">@{p.text}</Link>
              ) : (
                <span key={j}>{p.text}</span>
              )
            )}
          </span>
        )
      )}
    </>
  );
}

const PAGE = 10;

function timeAgo(iso: string) {
  const s = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h`;
  const d = Math.round(h / 24);
  if (d < 7) return `${d}d`;
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export type FeedMe = { id: string; name: string; username: string | null; avatar: string | null; role: string | null; genre: string | null; tier?: "free" | "pro" | "premium" };

/**
 * The home feed. `newPost` is a post the user just published; it's added to the top.
 */
export default function HomeFeed({ newPost, me }: { newPost: SavedPost | null; me: FeedMe | null }) {
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [authors, setAuthors] = useState<Record<string, Author>>({});
  const [liked, setLiked] = useState<Record<string, boolean>>({});
  const [following, setFollowing] = useState<Record<string, boolean>>({});
  const [saved, setSaved] = useState<Record<string, boolean>>({});
  const [hidden, setHidden] = useState<string[]>([]);
  const [tab, setTab] = useState<Tab>("all");
  const [toast, setToast] = useState<string | null>(null);
  const [viewerId, setViewerId] = useState<string | null>(me?.id ?? null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (offset: number) => {
    const res = await fetch(`/api/feed?offset=${offset}&limit=${PAGE}${tab === "following" ? "&tab=following" : tab === "shop" ? "&tab=shop" : ""}`, { credentials: "include", cache: "no-store" });
    if (!res.ok) throw new Error("Could not load the feed.");
    return (await res.json()) as {
      posts: FeedPost[];
      authors: Record<string, Author>;
      liked: Record<string, boolean>;
      following?: Record<string, boolean>;
      saved?: Record<string, boolean>;
      viewerId?: string | null;
    };
  }, [tab]);

  // Posts hidden with "Hide this post" stay hidden on this device.
  useEffect(() => {
    const t = setTimeout(() => setHidden(readHidden()), 0);
    return () => clearTimeout(t);
  }, []);

  function flash(msg: string) {
    setToast(msg);
    setTimeout(() => setToast((t) => (t === msg ? null : t)), 3500);
  }

  async function toggleSave(post: FeedPost) {
    const next = !saved[post.id];
    setSaved((m) => ({ ...m, [post.id]: next }));
    try {
      const res = await fetch(`/api/posts/${post.id}/save`, { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ saved: next }) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || "Couldn't save. Please try again.");
      flash(next ? "Saved. Find it any time in Saved Items." : "Removed from Saved Items.");
    } catch (e) {
      setSaved((m) => ({ ...m, [post.id]: !next }));
      flash(e instanceof Error ? e.message : "Couldn't save. Please try again.");
    }
  }

  function hide(post: FeedPost) {
    const next = [...new Set([...hidden, post.id])].slice(-500);
    setHidden(next);
    try {
      window.localStorage.setItem(HIDDEN_KEY, JSON.stringify(next));
    } catch {
      /* storage unavailable: hidden until refresh */
    }
    flash("Post hidden. You won't see it on this device.");
  }

  // Follow / unfollow a post's author (updates every post by that author).
  async function toggleFollow(authorId: string) {
    const next = !following[authorId];
    setFollowing((f) => ({ ...f, [authorId]: next }));
    try {
      const res = await fetch("/api/follows/toggle", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ targetType: "user", targetId: authorId, following: next }),
      });
      if (!res.ok) throw new Error();
      const d = await res.json();
      setFollowing((f) => ({ ...f, [authorId]: !!d.following }));
    } catch {
      setFollowing((f) => ({ ...f, [authorId]: !next }));
    }
  }

  useEffect(() => {
    let alive = true;
    const t = setTimeout(() => alive && setLoading(true), 0);
    load(0)
      .then((d) => {
        if (!alive) return;
        setPosts(d.posts);
        setAuthors(d.authors);
        setLiked(d.liked);
        setFollowing(d.following ?? {});
        setSaved(d.saved ?? {});
        if (d.viewerId) setViewerId(d.viewerId);
        setHasMore(d.posts.length === PAGE);
      })
      .catch((e) => alive && setError(e.message))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [load]);

  // Put a freshly published post on top (once).
  useEffect(() => {
    if (!newPost) return;
    setPosts((cur) => (cur.some((p) => p.id === newPost.id) ? cur : [newPost, ...cur]));
    if (me) setAuthors((a) => ({ ...a, [me.id]: { name: me.name, username: me.username, avatar: me.avatar, role: me.role, genre: me.genre } }));
  }, [newPost, me]);

  async function loadMore() {
    setLoadingMore(true);
    try {
      const d = await load(posts.length);
      setPosts((cur) => [...cur, ...d.posts.filter((p) => !cur.some((c) => c.id === p.id))]);
      setAuthors((a) => ({ ...a, ...d.authors }));
      setLiked((l) => ({ ...l, ...d.liked }));
      setFollowing((f) => ({ ...f, ...(d.following ?? {}) }));
      setSaved((m) => ({ ...m, ...(d.saved ?? {}) }));
      setHasMore(d.posts.length === PAGE);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load more.");
    } finally {
      setLoadingMore(false);
    }
  }

  async function toggleHype(post: FeedPost) {
    const was = !!liked[post.id];
    // Optimistic update, then confirm with the server's real count.
    setLiked((l) => ({ ...l, [post.id]: !was }));
    setPosts((cur) => cur.map((p) => (p.id === post.id ? { ...p, like_count: Math.max(0, (p.like_count ?? 0) + (was ? -1 : 1)) } : p)));
    try {
      const res = await fetch("/api/posts/like", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ postId: post.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error();
      setLiked((l) => ({ ...l, [post.id]: data.liked }));
      setPosts((cur) => cur.map((p) => (p.id === post.id ? { ...p, like_count: data.likeCount } : p)));
    } catch {
      setLiked((l) => ({ ...l, [post.id]: was }));
      setPosts((cur) => cur.map((p) => (p.id === post.id ? { ...p, like_count: post.like_count } : p)));
    }
  }

  const tabs = (
    <div className="flex items-center gap-2" role="tablist" aria-label="Feed">
      {([["all", "For you"], ["following", "Following"], ["shop", "Shop"]] as const).map(([id, label]) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={tab === id}
          onClick={() => tab !== id && setTab(id)}
          className={`px-4 py-1.5 rounded-full text-sm font-bold border transition-colors ${tab === id ? "bg-emerald-600 border-emerald-600 text-white" : "bg-white dark:bg-zinc-900 border-gray-200 dark:border-zinc-700 text-gray-700 dark:text-gray-300 hover:border-emerald-400"}`}
        >
          {label}
        </button>
      ))}
    </div>
  );
  const toastEl = toast && (
    <p role="status" className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 rounded-full bg-zinc-900 text-white text-sm font-semibold px-5 py-2.5 shadow-lg max-w-[90vw] text-center">{toast}</p>
  );
  const visible = posts.filter((p) => !hidden.includes(p.id));

  if (loading) {
    return (
      <div className="space-y-4" aria-label="Loading posts">
        {me && tabs}
        {[0, 1].map((i) => (
          <div key={i} className="bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 p-5 shadow-sm animate-pulse">
            <div className="flex gap-3">
              <div className="w-12 h-12 rounded-full bg-gray-200 dark:bg-zinc-800" />
              <div className="flex-1 space-y-2">
                <div className="h-4 w-40 rounded bg-gray-200 dark:bg-zinc-800" />
                <div className="h-3 w-24 rounded bg-gray-100 dark:bg-zinc-800" />
                <div className="h-16 w-full rounded bg-gray-100 dark:bg-zinc-800 mt-3" />
              </div>
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (error && posts.length === 0) {
    return (
      <div className="space-y-4">{me && tabs}<div className="bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 p-6 text-center text-sm text-gray-600 dark:text-gray-400">
        {error}
      </div></div>
    );
  }

  if (visible.length === 0) {
    return (
      <div className="space-y-4">
        {me && tabs}
        <div className="bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 p-8 text-center">
          <p className="font-bold text-gray-900 dark:text-white">{tab === "following" ? "Nothing from people you follow yet" : tab === "shop" ? "Nothing for sale yet" : "No posts yet"}</p>
          <p className="text-sm text-gray-500 mt-1">{tab === "following" ? "Follow artists, producers and venues to see their updates here." : tab === "shop" ? "Sell a beat, a service, a licence, gear or tickets with Sell in the post box above, or say what you want to buy with Wanted." : "Share your first update above, or follow some artists to fill your feed."}</p>
          {tab === "following" && <Link href="/network" className="mt-4 inline-block px-5 py-2 rounded-full text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700">Find people to follow</Link>}
        </div>
        {toastEl}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {me && tabs}
      {visible.map((post) => (
        <PostCard
          key={post.id}
          post={post}
          author={authors[post.author_id]}
          liked={!!liked[post.id]}
          onHype={() => toggleHype(post)}
          onCommented={(count) =>
            setPosts((cur) => cur.map((p) => (p.id === post.id ? { ...p, comment_count: count ?? (p.comment_count ?? 0) + 1 } : p)))
          }
          isMine={!!viewerId && post.author_id === viewerId}
          canBoost={!!viewerId && post.author_id === viewerId && me?.tier === "premium" && !post.boosted && isPublicNow(post)}
          onBoosted={() => setPosts((cur) => [{ ...post, boosted: true }, ...cur.filter((p) => p.id !== post.id)])}
          following={!!following[post.author_id]}
          onFollow={() => toggleFollow(post.author_id)}
          onShared={(count) => setPosts((cur) => cur.map((p) => (p.id === post.id ? { ...p, share_count: count } : p)))}
          saved={!!saved[post.id]}
          onToggleSave={() => (me ? toggleSave(post) : flash("Log in to save posts."))}
          onHide={() => hide(post)}
          onEdited={(body, editedAt) => setPosts((cur) => cur.map((p) => (p.id === post.id ? { ...p, body, edited_at: editedAt } : p)))}
          onDeleted={() => {
            setPosts((cur) => cur.filter((p) => p.id !== post.id));
            flash("Post deleted.");
          }}
          onFlash={flash}
          signedIn={!!me}
        />
      ))}

      {hasMore && (
        <button
          type="button"
          onClick={loadMore}
          disabled={loadingMore}
          className="w-full py-3 text-sm font-semibold text-emerald-700 dark:text-emerald-400 bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 hover:bg-emerald-50 dark:hover:bg-zinc-800 disabled:opacity-50"
        >
          {loadingMore ? "Loading…" : "Show more posts"}
        </button>
      )}
      {toastEl}
    </div>
  );
}

function PostCard({
  post,
  author,
  liked,
  onHype,
  onCommented,
  isMine,
  following,
  onFollow,
  onShared,
  canBoost,
  onBoosted,
  saved,
  onToggleSave,
  onHide,
  onEdited,
  onDeleted,
  onFlash,
  signedIn,
}: {
  saved: boolean;
  onToggleSave: () => void;
  onHide: () => void;
  onEdited: (body: string | null, editedAt: string) => void;
  onDeleted: () => void;
  onFlash: (msg: string) => void;
  signedIn: boolean;
  canBoost: boolean;
  onBoosted: () => void;
  post: FeedPost;
  author?: Author;
  liked: boolean;
  onHype: () => void;
  onCommented: (count?: number) => void;
  isMine: boolean;
  following: boolean;
  onFollow: () => void;
  onShared: (count: number) => void;
}) {
  const [boostNote, setBoostNote] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(post.body ?? "");
  const [saving, setSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [reportReason, setReportReason] = useState(REPORT_REASONS[0]);
  const [reportDetails, setReportDetails] = useState("");

  async function saveEdit() {
    setSaving(true);
    setEditError(null);
    try {
      const res = await fetch(`/api/posts/${post.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ body: draft }) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || "Couldn't save your changes.");
      onEdited(d.body ?? null, d.edited_at);
      setEditing(false);
      onFlash("Post updated.");
    } catch (e) {
      setEditError(e instanceof Error ? e.message : "Couldn't save your changes.");
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    setDeleting(true);
    try {
      const res = await fetch(`/api/posts/${post.id}`, { method: "DELETE", credentials: "include" });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || "Couldn't delete the post.");
      setConfirmDelete(false);
      onDeleted();
    } catch (e) {
      onFlash(e instanceof Error ? e.message : "Couldn't delete the post.");
      setDeleting(false);
    }
  }

  async function sendReport() {
    try {
      const res = await fetch(`/api/posts/${post.id}/report`, { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ reason: reportReason, details: reportDetails }) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || "Couldn't send the report.");
      setReporting(false);
      setReportDetails("");
      onFlash("Thanks. GRID's safety team will review this post.");
    } catch (e) {
      onFlash(e instanceof Error ? e.message : "Couldn't send the report.");
    }
  }
  const [confirmBoost, setConfirmBoost] = useState(false);
  const [boosting, setBoosting] = useState(false);
  async function boost() {
    setConfirmBoost(false);
    setBoosting(true);
    try {
      const res = await fetch(`/api/posts/${post.id}/boost`, { method: "POST", credentials: "include" });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) return setBoostNote(d.error || "Could not boost.");
      setBoostNote("Boosted: pinned to the top of the feed for 24 hours.");
      onBoosted();
    } catch {
      setBoostNote("Couldn't reach the server. Try again.");
    } finally {
      setBoosting(false);
    }
  }

  // Count a share once the user copies the link or picks a destination.
  async function countShare() {
    try {
      const res = await incrementShare(post.id);
      if ("share_count" in res && typeof res.share_count === "number") onShared(res.share_count);
    } catch {
      /* count not saved: the link was still shared */
    }
  }
  const [replyOpen, setReplyOpen] = useState(false);
  const [reply, setReply] = useState("");
  const [sending, setSending] = useState(false);
  const [replyError, setReplyError] = useState<string | null>(null);
  const [comments, setComments] = useState<FeedComment[] | null>(null);
  const [loadingComments, setLoadingComments] = useState(false);

  const name = author?.name ?? "GRID member";
  const profileHref = author?.username ? `/u/${author.username}` : null;

  const FAILED = "Couldn't reach the server. Refresh the page and try again.";

  async function loadComments() {
    setLoadingComments(true);
    try {
      const res = await getComments(post.id);
      if ("comments" in res) setComments(res.comments);
      else setReplyError(res.error);
    } catch {
      setReplyError(FAILED);
      setComments([]);
    } finally {
      setLoadingComments(false);
    }
  }

  // Reply button: open the box and show the existing replies.
  function toggleReplies() {
    const open = !replyOpen;
    setReplyOpen(open);
    if (open && comments === null) void loadComments();
  }

  async function sendReply() {
    if (!reply.trim()) return;
    setSending(true);
    setReplyError(null);
    let res: Awaited<ReturnType<typeof addComment>>;
    try {
      res = await addComment(post.id, reply);
    } catch {
      setSending(false);
      return setReplyError(FAILED);
    }
    setSending(false);
    if ("error" in res && res.error) return setReplyError(res.error);
    setReply("");
    if ("comment" in res && res.comment) {
      const c = res.comment;
      setComments((cur) => [...(cur ?? []), c]);
    }
    onCommented("comment_count" in res ? res.comment_count : undefined);
  }

  async function removeComment(id: string) {
    if (!window.confirm("Delete this reply?")) return;
    let res: Awaited<ReturnType<typeof deleteComment>>;
    try {
      res = await deleteComment(id);
    } catch {
      return setReplyError(FAILED);
    }
    if ("error" in res && res.error) return setReplyError(res.error);
    setComments((cur) => (cur ?? []).filter((c) => c.id !== id));
    onCommented("comment_count" in res ? res.comment_count : undefined);
  }

  const avatar = author?.avatar ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={author.avatar} alt="" className="w-12 h-12 rounded-full object-cover flex-shrink-0" />
  ) : (
    <div className="w-12 h-12 rounded-full bg-emerald-700 text-white grid place-items-center font-bold flex-shrink-0 text-lg">{initials(name)}</div>
  );

  return (
    <article className={`bg-white dark:bg-zinc-900 rounded-xl border p-5 shadow-sm ${post.boosted ? "border-emerald-300 dark:border-emerald-800" : "border-gray-200 dark:border-zinc-800"}`}>
      {post.boosted && <p className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-400"><Rocket className="w-3.5 h-3.5" aria-hidden="true" /> Promoted</p>}
      <div className="flex items-start gap-3">
        {profileHref ? <Link href={profileHref}>{avatar}</Link> : avatar}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <p className="font-bold text-gray-900 dark:text-white text-base truncate">
              {profileHref ? <Link href={profileHref} className="hover:underline">{name}</Link> : name}
            </p>
            {author?.pro && <ProBadge tier={author.tier} />}
            {typeBadge(post.post_type) && <span className="flex-shrink-0 rounded-full bg-emerald-50 dark:bg-emerald-900/30 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-800 dark:text-emerald-300">{typeBadge(post.post_type)}</span>}
            {!isMine && (
              <button
                type="button"
                onClick={onFollow}
                aria-pressed={following}
                className={`flex-shrink-0 text-xs font-bold px-3 py-0.5 rounded-full transition-colors ${
                  following
                    ? "bg-gray-200 text-gray-700 dark:bg-zinc-700 dark:text-gray-300"
                    : "border border-emerald-600 text-emerald-700 hover:bg-emerald-50 dark:text-emerald-400"
                }`}
              >
                {following ? "Following" : "+ Follow"}
              </button>
            )}
            {signedIn && (
              <div className="ml-auto">
                <PostMenu
                  isMine={isMine}
                  saved={saved}
                  postUrl={typeof window !== "undefined" ? `${window.location.origin}/post/${post.id}` : `/post/${post.id}`}
                  onEdit={() => {
                    setDraft(post.body ?? "");
                    setEditError(null);
                    setEditing(true);
                  }}
                  onDelete={() => setConfirmDelete(true)}
                  onToggleSave={onToggleSave}
                  onHide={onHide}
                  onReport={() => setReporting(true)}
                />
              </div>
            )}
          </div>
          <p className="text-xs text-gray-500">
            {roleLabel(author?.role, author?.genre)}{!isScheduled(post) && <> · <time dateTime={post.created_at}>{timeAgo(post.created_at)}</time></>}
            {post.edited_at && <span title={`Edited ${new Date(post.edited_at).toLocaleString("en-GB")}`}> · Edited</span>}
            <AudienceNote post={post} />
          </p>

          {editing ? (
            <div className="mt-3">
              <label htmlFor={`edit-${post.id}`} className="sr-only">Edit your post</label>
              <textarea
                id={`edit-${post.id}`}
                rows={Math.min(10, Math.max(3, draft.split("\n").length + 1))}
                maxLength={2000}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                autoFocus
                className="w-full bg-gray-50 dark:bg-zinc-800 border border-gray-300 dark:border-zinc-700 rounded-xl px-3 py-2 text-[15px] focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
              />
              {editError && <p role="alert" className="text-xs text-red-600 mt-1">{editError}</p>}
              <div className="mt-2 flex items-center justify-between gap-2">
                <span className="text-xs text-gray-500">{draft.length}/2000 · Photos, audio and events stay as they are.</span>
                <div className="flex gap-2">
                  <button type="button" onClick={() => setEditing(false)} className={`${ACTION} ${ACTION_IDLE}`}>Cancel</button>
                  <button type="button" onClick={saveEdit} disabled={saving || draft === (post.body ?? "")} className={ACTION_PRIMARY}>{saving ? "Saving…" : "Save changes"}</button>
                </div>
              </div>
            </div>
          ) : (
            post.body && <p className="text-[15px] text-gray-800 dark:text-gray-200 mt-3 whitespace-pre-wrap break-words"><Linkified text={post.body} /></p>
          )}

          {post.image_url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={post.image_url} alt="" loading="lazy" className="mt-3 w-full max-h-[480px] object-cover rounded-xl bg-gray-100 dark:bg-zinc-800" />
          )}
          {post.video_url && (
            <video src={post.video_url} controls playsInline preload="metadata" className="mt-3 w-full max-h-[480px] rounded-xl bg-black" />
          )}
          {post.audio_url && (
            <div className="mt-3 rounded-xl border border-gray-100 dark:border-zinc-800 bg-gray-50 dark:bg-zinc-800/50 p-3">
              {(post.audio_title || post.audio_artist) && (
                <p className="text-sm font-semibold text-gray-900 dark:text-white mb-2 truncate">
                  {post.audio_title}
                  {post.audio_artist ? <span className="font-normal text-gray-500"> — {post.audio_artist}</span> : null}
                </p>
              )}
              <audio src={post.audio_url} controls preload="none" className="w-full" />
            </div>
          )}

          <PostExtras post={post} />
          {(post as { session?: SessionCard }).session && <SessionPostCard s={(post as { session?: SessionCard }).session!} signedIn={signedIn} />}
          {post.item_kind && post.item !== undefined && <ShopCard item={post.item} isMine={isMine} signedIn={signedIn} />}
          {post.poll_options && post.poll_options.length > 1 && <PollView post={post} signedIn={signedIn} />}
          {post.looking_roles && post.looking_roles.length > 0 && <LookingView post={post} authorName={name} isMine={isMine} signedIn={signedIn} />}
          {post.wanted_kind && <WantedView post={post} authorName={name} isMine={isMine} signedIn={signedIn} />}

          {post.event && (
            <Link
              href={`/events/${post.event.id}`}
              className="mt-3 flex overflow-hidden rounded-xl border border-gray-200 dark:border-zinc-700 hover:border-emerald-400 transition-colors"
            >
              {post.event.hero_image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={post.event.hero_image} alt="" className="w-28 object-cover bg-gray-100 dark:bg-zinc-800" />
              ) : (
                <span className="w-28 grid place-items-center bg-emerald-100 text-emerald-800 text-2xl">&#128197;</span>
              )}
              <span className="flex-1 min-w-0 p-3">
                <span className="block text-[11px] font-bold uppercase tracking-wide text-emerald-700">{eventDate(post.event.start_date)}</span>
                <span className="block font-semibold text-gray-900 dark:text-white truncate">{post.event.title}</span>
                <span className="block text-xs text-gray-500 truncate">
                  {[post.event.venue_name, post.event.venue_city].filter(Boolean).join(", ")}
                </span>
                <span className="mt-1 inline-block text-xs font-semibold text-emerald-700">View event &rarr;</span>
              </span>
            </Link>
          )}

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 mt-4 pt-4 border-t border-gray-100 dark:border-zinc-800">
            <button
              type="button"
              onClick={onHype}
              aria-pressed={liked}
              aria-label={liked ? "Unlike" : "Like"}
              className={`${ACTION} ${liked ? "border-rose-200 bg-rose-50 text-rose-600 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-400" : ACTION_IDLE + " hover:!border-rose-300 hover:!text-rose-600 hover:!bg-rose-50 dark:hover:!bg-rose-950/30"}`}
            >
              <Heart className={`w-4 h-4 transition-transform ${liked ? "fill-current scale-110" : ""}`} aria-hidden="true" /> <span className="sr-only sm:not-sr-only">Like</span>
              {post.like_count ? <Count n={post.like_count} /> : null}
            </button>
            <button
              type="button"
              onClick={toggleReplies}
              aria-expanded={replyOpen}
              className={`${ACTION} ${replyOpen ? ACTION_ON : ACTION_IDLE}`}
            >
              <MessageCircle className="w-4 h-4" aria-hidden="true" /> <span className="sr-only sm:not-sr-only">Reply</span>
              {post.comment_count ? <Count n={post.comment_count} /> : null}
            </button>
            <ShareMenu
              url={typeof window !== "undefined" ? `${window.location.origin}/post/${post.id}` : `/post/${post.id}`}
              text={post.body ?? `${name} on GRID`}
              label={<><span className="sr-only sm:not-sr-only">Share</span>{post.share_count ? <Count n={post.share_count} /> : null}</>}
              onShared={countShare}
              icon={<Share2 className="w-4 h-4" aria-hidden="true" />}
              buttonClassName={(open) => `${ACTION} ${open ? ACTION_ON : ACTION_IDLE}`}
            />
            {!isMine && <TipButton targetType="post" targetId={post.id} creatorName={name} className={`${ACTION} ${ACTION_IDLE}`} label={<span className="sr-only sm:not-sr-only">Tip</span>} />}
            {canBoost && (
              <div className="ml-auto flex items-center gap-2">
                {confirmBoost ? (
                  <>
                    <span className="hidden sm:inline text-xs text-gray-500">Pin for 24h? Uses your 1 monthly boost.</span>
                    <button type="button" onClick={() => setConfirmBoost(false)} className={`${ACTION} ${ACTION_IDLE}`}>
                      Cancel
                    </button>
                    <button type="button" onClick={boost} className={ACTION_PRIMARY}>
                      <Rocket className="w-4 h-4" aria-hidden="true" /> Confirm boost
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmBoost(true)}
                    disabled={boosting}
                    title="Pin this post to the top of everyone's feed for 24 hours (Premium: 1 per month)"
                    className={ACTION_PRIMARY}
                  >
                    <Rocket className="w-4 h-4" aria-hidden="true" /> {boosting ? "Boosting…" : "Boost post"}
                  </button>
                )}
              </div>
            )}
            {isMine && !post.boosted && isPublicNow(post) && (!canBoost || !!boostNote) && (
              <div className="ml-auto">
                <PromoteButton kind="post" refId={post.id} label={<span className="sr-only sm:not-sr-only">Promote</span>} className={ACTION_PRIMARY} />
              </div>
            )}
          </div>
          {boostNote && <p role="status" className="mt-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400">{boostNote}</p>}

          {replyOpen && (
            <ul className="mt-3 space-y-3" aria-label="Replies">
              {loadingComments && <li className="text-xs text-gray-500">Loading replies…</li>}
              {comments?.map((c) => (
                <li key={c.id} className="flex items-start gap-2">
                  {c.author.avatar ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={c.author.avatar} alt="" className="w-8 h-8 rounded-full object-cover flex-shrink-0" />
                  ) : (
                    <span className="w-8 h-8 rounded-full bg-emerald-700 text-white grid place-items-center text-[11px] font-bold flex-shrink-0">
                      {initials(c.author.name)}
                    </span>
                  )}
                  <div className="min-w-0 flex-1 rounded-xl bg-gray-50 dark:bg-zinc-800 px-3 py-2">
                    <p className="text-xs">
                      {c.author.username ? (
                        <Link href={`/u/${c.author.username}`} className="font-semibold text-gray-900 dark:text-white hover:underline">{c.author.name}</Link>
                      ) : (
                        <span className="font-semibold text-gray-900 dark:text-white">{c.author.name}</span>
                      )}
                      <span className="text-gray-500"> · {timeAgo(c.created_at)}</span>
                      {c.mine && (
                        <button type="button" onClick={() => removeComment(c.id)} className="ml-2 text-gray-400 hover:text-red-600">
                          Delete
                        </button>
                      )}
                    </p>
                    <p className="text-sm text-gray-800 dark:text-gray-200 whitespace-pre-wrap break-words">{c.body}</p>
                  </div>
                </li>
              ))}
              {comments?.length === 0 && !loadingComments && <li className="text-xs text-gray-500">No replies yet. Be the first.</li>}
            </ul>
          )}

          {replyOpen && (
            <div className="mt-3">
              <textarea
                rows={2}
                maxLength={500}
                value={reply}
                onChange={(e) => setReply(e.target.value)}
                placeholder={`Reply to ${name}…`}
                aria-label={`Reply to ${name}`}
                className="w-full bg-gray-50 dark:bg-zinc-800 border border-gray-300 dark:border-zinc-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-emerald-500 resize-none"
              />
              {replyError && <p role="alert" className="text-xs text-red-600 mt-1">{replyError}</p>}
              <div className="flex justify-end gap-2 mt-2">
                <button type="button" onClick={() => setReplyOpen(false)} className="text-sm font-semibold text-gray-600 dark:text-gray-400 px-3 py-1.5">
                  Hide replies
                </button>
                <button
                  type="button"
                  onClick={sendReply}
                  disabled={!reply.trim() || sending}
                  className="text-sm font-semibold bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white px-4 py-1.5 rounded-md"
                >
                  {sending ? "Sending…" : "Send reply"}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {confirmDelete && (
        <Dialog title="Delete this post?" onClose={() => !deleting && setConfirmDelete(false)}>
          <p className="text-sm text-gray-600 dark:text-gray-400 mt-2">It will be removed from GRID for everyone, with its likes and replies. This can&apos;t be undone.</p>
          <div className="mt-5 flex justify-end gap-2">
            <button type="button" onClick={() => setConfirmDelete(false)} disabled={deleting} className={`${ACTION} ${ACTION_IDLE}`}>Cancel</button>
            <button type="button" onClick={remove} disabled={deleting} className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full text-sm font-bold text-white bg-red-600 hover:bg-red-700 disabled:opacity-50">{deleting ? "Deleting…" : "Delete post"}</button>
          </div>
        </Dialog>
      )}

      {reporting && (
        <Dialog title="Report this post" onClose={() => setReporting(false)}>
          <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">Reports are private. {name} won&apos;t know who sent it.</p>
          <fieldset className="mt-4 space-y-2">
            <legend className="sr-only">Reason</legend>
            {REPORT_REASONS.map((r) => (
              <label key={r} className={`flex items-center gap-3 rounded-xl border px-3 py-2 text-sm cursor-pointer ${reportReason === r ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-900/20" : "border-gray-200 dark:border-zinc-700"}`}>
                <input type="radio" name={`reason-${post.id}`} value={r} checked={reportReason === r} onChange={() => setReportReason(r)} className="accent-emerald-600" /> {r}
              </label>
            ))}
          </fieldset>
          <label htmlFor={`rd-${post.id}`} className="block text-sm font-semibold text-gray-800 dark:text-gray-200 mt-4">Anything else? <span className="font-normal text-gray-500">(optional)</span></label>
          <textarea id={`rd-${post.id}`} rows={2} maxLength={500} value={reportDetails} onChange={(e) => setReportDetails(e.target.value)} className="mt-1 w-full bg-gray-50 dark:bg-zinc-800 border border-gray-300 dark:border-zinc-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-emerald-500" />
          <div className="mt-4 flex justify-end gap-2">
            <button type="button" onClick={() => setReporting(false)} className={`${ACTION} ${ACTION_IDLE}`}>Cancel</button>
            <button type="button" onClick={sendReport} className={ACTION_PRIMARY}>Send report</button>
          </div>
        </Dialog>
      )}
    </article>
  );
}

/** "Out 12 Mar 2027" for a future release, "Released 3 Dec 2026" for a past one. */
function releaseText(date: string | null | undefined) {
  if (!date) return null;
  const d = new Date(date + "T12:00:00Z");
  if (isNaN(d.getTime())) return null;
  return `${d.getTime() > Date.now() ? "Out" : "Released"} ${d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}`;
}

/** Player, credits, genres and the post's button (new post types; old posts show nothing here). */
function PostExtras({ post }: { post: FeedPost }) {
  const embed = embedFor(post.link_url);
  const cta = ctaFor(post);
  const hasMeta = !!(post.credits || post.release_date || (post.tags && post.tags.length));
  if (!embed && !cta && !hasMeta) return null;
  const released = releaseText(post.release_date);
  return (
    <div className="mt-3 space-y-2">
      {embed && (
        <ConsentEmbed
          src={embed.src}
          title={`${embed.provider} player`}
          height={embed.height}
          loading="lazy"
          allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
          className="w-full rounded-xl border-0 bg-gray-100 dark:bg-zinc-800"
        />
      )}
      {(hasMeta || cta) && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-gray-100 dark:border-zinc-800 bg-gray-50 dark:bg-zinc-800/50 px-3 py-2">
          <div className="min-w-0 text-xs text-gray-600 dark:text-gray-400 space-y-1">
            {post.credits && <p className="font-semibold text-gray-800 dark:text-gray-200">{post.credits}</p>}
            {released && <p>{released}</p>}
            {post.tags && post.tags.length > 0 && (
              <p className="flex flex-wrap gap-1">
                {post.tags.map((t) => <Link key={t} href={JUKE_GENRES.some((g) => g.id === t) ? `/juke?genre=${encodeURIComponent(t)}` : `/search?q=${encodeURIComponent("#" + t)}`} className="rounded-full bg-emerald-50 dark:bg-emerald-900/30 px-2 py-0.5 font-semibold text-emerald-800 dark:text-emerald-300 hover:underline">{tagLabel(t)}</Link>)}
              </p>
            )}
          </div>
          {cta && (
            cta.external
              ? <a href={cta.href} target="_blank" rel="noopener noreferrer nofollow ugc" className={ACTION_PRIMARY}>{cta.label}</a>
              : <Link href={cta.href} className={ACTION_PRIMARY}>{cta.label}</Link>
          )}
        </div>
      )}
    </div>
  );
}

/** "2 days left", "Closes in 5 hours", "Closed". */
function pollTimeLeft(closes: string | null | undefined) {
  if (!closes) return { open: true, text: "" };
  const ms = Date.parse(closes) - Date.now();
  if (ms <= 0) return { open: false, text: "Final results" };
  const h = Math.ceil(ms / 3600000);
  return { open: true, text: h > 24 ? `${Math.ceil(h / 24)} days left` : `${h} hour${h === 1 ? "" : "s"} left` };
}

/** Poll: vote with one tap; results show after you vote or once it closes. */
function PollView({ post, signedIn }: { post: FeedPost; signedIn: boolean }) {
  const [state, setState] = useState<PollState>(post.poll ?? { counts: post.poll_options!.map(() => 0), total: 0, pct: post.poll_options!.map(() => 0), mine: null });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const left = pollTimeLeft(post.poll_closes_at);
  const showResults = state.mine !== null || !left.open;
  async function vote(i: number) {
    if (!signedIn) return setErr("Log in to vote.");
    setBusy(true);
    setErr(null);
    const r = await fetch(`/api/posts/${post.id}/vote`, { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ option: i }) }).catch(() => null);
    const d = await r?.json().catch(() => ({}));
    setBusy(false);
    if (!r?.ok) return setErr(d?.error || "Couldn't save your vote.");
    setState(d as PollState);
  }
  return (
    <div className="mt-3 space-y-2" role="group" aria-label="Poll">
      {post.poll_options!.map((o, i) => {
        const mine = state.mine === i;
        return showResults ? (
          <button key={i} type="button" disabled={busy || !left.open} onClick={() => vote(i)} aria-pressed={mine} title={left.open ? "Change your vote" : undefined}
            className={`relative w-full overflow-hidden rounded-lg border px-3 py-2 text-left text-sm ${mine ? "border-emerald-500" : "border-gray-200 dark:border-zinc-700"} disabled:cursor-default`}>
            <span aria-hidden="true" className={`absolute inset-y-0 left-0 ${mine ? "bg-emerald-100 dark:bg-emerald-900/40" : "bg-gray-100 dark:bg-zinc-800"}`} style={{ width: `${state.pct[i] ?? 0}%` }} />
            <span className="relative flex items-center justify-between gap-2">
              <span className="font-semibold text-gray-900 dark:text-white">{o}{mine && <span className="ml-1.5 text-[10px] font-bold uppercase text-emerald-700">Your vote</span>}</span>
              <span className="font-bold text-gray-700 dark:text-gray-300">{state.pct[i] ?? 0}%</span>
            </span>
          </button>
        ) : (
          <button key={i} type="button" disabled={busy} onClick={() => vote(i)} className="w-full rounded-lg border border-emerald-600 px-3 py-2 text-sm font-bold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-900/20 disabled:opacity-60">
            {o}
          </button>
        );
      })}
      <p className="text-xs text-gray-500">{state.total} vote{state.total === 1 ? "" : "s"}{left.text ? ` · ${left.text}` : ""}</p>
      {err && <p role="alert" className="text-xs text-red-600">{err}</p>}
    </div>
  );
}

/** Looking for: who, where, when, budget, and an "I'm interested" button that sends a message. */
function LookingView({ post, authorName, isMine, signedIn }: { post: FeedPost; authorName: string; isMine: boolean; signedIn: boolean }) {
  const first = authorName.split(" ")[0];
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState(`Hi ${first}, I'm interested in your post${post.body ? `: “${post.body.slice(0, 80)}${post.body.length > 80 ? "…" : ""}”` : ""}. `);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function send() {
    setBusy(true);
    setErr(null);
    const s = await fetch("/api/messages/start", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ otherUserId: post.author_id }) }).catch(() => null);
    const sd = await s?.json().catch(() => ({}));
    if (!s?.ok || !sd?.conversationId) { setBusy(false); return setErr(sd?.error || "Couldn't start the conversation."); }
    const m = await fetch("/api/messages/send", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ conversationId: sd.conversationId, body: msg.trim().slice(0, 4000) }) }).catch(() => null);
    const md = await m?.json().catch(() => ({}));
    setBusy(false);
    if (!m?.ok) return setErr(md?.error || "Couldn't send the message.");
    setDone(true);
    setOpen(false);
  }
  const facts = [post.looking_where && ["Where", post.looking_where], post.looking_when && ["When", post.looking_when], post.looking_budget && ["Budget", post.looking_budget]].filter(Boolean) as [string, string][];
  return (
    <div className="mt-3 rounded-xl border border-gray-100 dark:border-zinc-800 bg-gray-50 dark:bg-zinc-800/50 p-3 space-y-2">
      <p className="flex flex-wrap gap-1.5">
        {post.looking_roles!.map((r) => <span key={r} className="rounded-full bg-emerald-600 px-2.5 py-0.5 text-xs font-bold text-white">{lookingRoleLabel(r)}</span>)}
      </p>
      {facts.length > 0 && (
        <dl className="grid grid-cols-3 gap-2 text-xs">
          {facts.map(([k, v]) => <div key={k}><dt className="font-bold uppercase tracking-wide text-gray-500 text-[10px]">{k}</dt><dd className="font-semibold text-gray-900 dark:text-white">{v}</dd></div>)}
        </dl>
      )}
      {!isMine && (
        done ? (
          <p role="status" className="text-sm font-semibold text-emerald-700">Message sent. <Link href={`/messages?to=${post.author_id}`} className="underline">Open the chat</Link></p>
        ) : open ? (
          <div className="space-y-2">
            <label htmlFor={`lf-${post.id}`} className="sr-only">Your message</label>
            <textarea id={`lf-${post.id}`} rows={3} maxLength={4000} value={msg} onChange={(e) => setMsg(e.target.value)} className="w-full bg-white dark:bg-zinc-900 border border-gray-300 dark:border-zinc-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-emerald-500" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setOpen(false)} className={`${ACTION} ${ACTION_IDLE}`}>Cancel</button>
              <button type="button" onClick={send} disabled={busy || !msg.trim()} className={ACTION_PRIMARY}>{busy ? "Sending…" : `Send to ${first}`}</button>
            </div>
          </div>
        ) : (
          <div className="flex justify-end">
            {signedIn
              ? <button type="button" onClick={() => setOpen(true)} className={ACTION_PRIMARY}>I&apos;m interested</button>
              : <Link href="/login?redirect=/home" className={ACTION_PRIMARY}>I&apos;m interested</Link>}
          </div>
        )
      )}
      {err && <p role="alert" className="text-xs text-red-600">{err}</p>}
    </div>
  );
}

/** "Scheduled · Fri 12 Mar, 00:00" (only the author sees it until then) and who can see the post. */
function AudienceNote({ post }: { post: FeedPost }) {
  const at = post.publish_at ? Date.parse(post.publish_at) : NaN;
  const future = !isNaN(at) && isFuture(at);
  return (
    <>
      {future && (
        <span className="ml-1 inline-flex items-center gap-1 rounded-full bg-amber-50 dark:bg-amber-900/30 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-800 dark:text-amber-300">
          <Clock className="w-3 h-3" aria-hidden="true" />Scheduled · {new Date(at).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
        </span>
      )}
      {post.audience === "followers" && <span className="ml-1 inline-flex items-center gap-1 text-[11px] font-semibold text-gray-600 dark:text-gray-400" title="Only followers can see this"><Users className="w-3 h-3" aria-hidden="true" />Followers</span>}
      {post.audience === "backstage" && <span className="ml-1 inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-400" title="Only Backstage members can see this"><Lock className="w-3 h-3" aria-hidden="true" />Backstage</span>}
    </>
  );
}
const isFuture = (ms: number) => ms > Date.now();
const isScheduled = (p: FeedPost) => !!p.publish_at && isFuture(Date.parse(p.publish_at));

const LICENCE_NAMES = { creator: ["Creator", "YouTube, TikTok, podcasts"], commercial: ["Commercial", "Ads & brand content"], sync: ["Sync", "Film, TV & games"] } as const;

/** Product card on a Sell post: price, proof and one button into GRID's existing checkout. */
function ShopCard({ item, isMine, signedIn }: { item: ShopItem | null; isMine: boolean; signedIn: boolean }) {
  const offered = item?.licence ? (Object.keys(LICENCE_NAMES) as (keyof typeof LICENCE_NAMES)[]).filter((k) => item.licence![k] !== null) : [];
  const [licence, setLicence] = useState<keyof typeof LICENCE_NAMES | null>(offered.includes("commercial") ? "commercial" : offered[0] ?? null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const router = useRouter();
  if (!item || !item.available) {
    return <p className="mt-3 rounded-xl border border-dashed border-gray-300 dark:border-zinc-700 px-3 py-3 text-sm text-gray-500 flex items-center gap-2"><ShoppingBag className="w-4 h-4" aria-hidden="true" />This item is no longer on sale.</p>;
  }
  async function buy() {
    if (!signedIn) return router.push("/login?redirect=/home");
    setBusy(true);
    setErr(null);
    const r = await fetch("/api/marketplace/checkout", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ listingId: item!.id }) }).catch(() => null);
    const d = await r?.json().catch(() => ({}));
    if (r?.status === 401) return router.push("/login?redirect=/home");
    if (!r?.ok || !d?.url) { setBusy(false); setErr(d?.error || "Couldn't start checkout. Try again."); return; }
    window.location.href = d.url;
  }
  const price = item.free ? "Free" : item.pricePence !== null ? gbp(item.pricePence) : null;
  const primary = "inline-flex items-center justify-center gap-1.5 h-9 px-4 rounded-full text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 whitespace-nowrap";
  const secondaryCls = "inline-flex items-center justify-center h-9 px-4 rounded-full text-sm font-bold border border-emerald-600 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-900/20 whitespace-nowrap";
  return (
    <div className="mt-3 rounded-xl border border-gray-200 dark:border-zinc-700 overflow-hidden">
      <div className="flex items-center gap-3 p-3">
        {item.cover ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={item.cover} alt="" loading="lazy" className="w-16 h-16 rounded-lg object-cover flex-shrink-0 bg-gray-100" />
        ) : <span className="w-16 h-16 rounded-lg bg-gradient-to-br from-emerald-500 to-emerald-800 text-white grid place-items-center flex-shrink-0"><ShoppingBag className="w-7 h-7" aria-hidden="true" /></span>}
        <div className="flex-1 min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">{item.label}</p>
          <p className="text-sm font-bold text-gray-900 dark:text-white truncate">{item.title}</p>
          <p className="text-xs text-gray-500 truncate">{[item.detail, item.proof].filter(Boolean).join(" · ")}</p>
        </div>
        {item.kind !== "licence" && price && (
          <div className="text-right flex-shrink-0">
            {item.priceFrom && <p className="text-[11px] text-gray-500 leading-none">From</p>}
            <p className="text-lg font-extrabold text-gray-900 dark:text-white">{price}</p>
          </div>
        )}
      </div>
      {item.kind === "licence" && item.licence && (
        <div className="px-3 pb-1 grid grid-cols-3 gap-2" role="radiogroup" aria-label="Licence type">
          {(Object.keys(LICENCE_NAMES) as (keyof typeof LICENCE_NAMES)[]).map((k) => {
            const p = item.licence![k];
            const on = licence === k;
            return (
              <button key={k} type="button" role="radio" aria-checked={on} disabled={p === null} onClick={() => setLicence(k)}
                className={`rounded-lg border p-2 text-center disabled:opacity-40 ${on ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-900/20" : "border-gray-200 dark:border-zinc-700"}`}>
                <span className="block text-xs font-bold text-gray-900 dark:text-white">{LICENCE_NAMES[k][0]}</span>
                <span className="block text-[10px] text-gray-500 leading-tight">{LICENCE_NAMES[k][1]}</span>
                <span className="block text-base font-extrabold mt-0.5 text-gray-900 dark:text-white">{p !== null ? gbp(p) : "—"}</span>
              </button>
            );
          })}
        </div>
      )}
      <div className="px-3 pb-3 pt-2 flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-[11px] text-gray-500 min-w-0"><ShieldCheck className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" aria-hidden="true" />{item.safe}</p>
        <div className="flex gap-2 ml-auto">
          {isMine ? (
            <Link href={ownerHref(item)} className={secondaryCls}>Manage your listing</Link>
          ) : item.kind === "licence" ? (
            licence && <Link href={`${item.action.href}?licence=${licence}`} className={primary}>License now · {gbp(item.licence![licence]!)}</Link>
          ) : (
            <>
              {item.secondary && <Link href={item.secondary.href} className={secondaryCls}>{item.secondary.label}</Link>}
              {item.action.checkout
                ? <button type="button" onClick={buy} disabled={busy} className={primary}>{busy ? "Opening checkout…" : item.action.label}</button>
                : <Link href={item.action.href} className={primary}>{item.action.label}</Link>}
            </>
          )}
        </div>
      </div>
      {err && <p role="alert" className="px-3 pb-3 text-xs text-red-600">{err}</p>}
    </div>
  );
}

/** "Send a message to the author" box (prefilled, editable), used by Wanted posts. */
function MessageAuthor({ authorId, first, start, button, signedIn }: { authorId: string; first: string; start: string; button: string; signedIn: boolean }) {
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState(start);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function send() {
    setBusy(true);
    setErr(null);
    const s = await fetch("/api/messages/start", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ otherUserId: authorId }) }).catch(() => null);
    const sd = await s?.json().catch(() => ({}));
    if (!s?.ok || !sd?.conversationId) { setBusy(false); return setErr(sd?.error || "Couldn't start the conversation."); }
    const m = await fetch("/api/messages/send", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ conversationId: sd.conversationId, body: msg.trim().slice(0, 4000) }) }).catch(() => null);
    const md = await m?.json().catch(() => ({}));
    setBusy(false);
    if (!m?.ok) return setErr(md?.error || "Couldn't send the message.");
    setDone(true);
    setOpen(false);
  }
  if (done) return <p role="status" className="text-sm font-semibold text-emerald-700">Offer sent. <Link href={`/messages?to=${authorId}`} className="underline">Open the chat</Link></p>;
  if (!open) {
    return (
      <div className="flex justify-end">
        {signedIn ? <button type="button" onClick={() => setOpen(true)} className={ACTION_PRIMARY}>{button}</button> : <Link href="/login?redirect=/home" className={ACTION_PRIMARY}>{button}</Link>}
      </div>
    );
  }
  return (
    <div className="space-y-2">
      <label className="block text-xs font-semibold text-gray-600 dark:text-gray-400">Your offer to {first}
        <textarea rows={3} maxLength={4000} value={msg} onChange={(e) => setMsg(e.target.value)} className="mt-1 w-full bg-white dark:bg-zinc-900 border border-gray-300 dark:border-zinc-700 rounded-lg px-3 py-2 text-sm font-normal focus:outline-none focus:border-emerald-500" />
      </label>
      <div className="flex justify-end gap-2">
        <button type="button" onClick={() => setOpen(false)} className={`${ACTION} ${ACTION_IDLE}`}>Cancel</button>
        <button type="button" onClick={send} disabled={busy || !msg.trim()} className={ACTION_PRIMARY}>{busy ? "Sending…" : `Send to ${first}`}</button>
      </div>
      {err && <p role="alert" className="text-xs text-red-600">{err}</p>}
    </div>
  );
}

/** "a Commercial licence", "a beat", "gear" — for the prefilled offer message. */
function wantedPhrase(kind: string | null | undefined, licence: string | null | undefined) {
  if (kind === "licence") return `a ${licence ? licence.charAt(0).toUpperCase() + licence.slice(1) + " " : ""}licence`;
  return ({ beat: "a beat", service: "a service", sample_pack: "a sample pack", gear: "gear", merch: "merch" } as Record<string, string>)[kind ?? ""] ?? "something";
}

/** Wanted: what they want, budget, date, "Send an offer", and matching items already on GRID. */
function WantedView({ post, authorName, isMine, signedIn }: { post: FeedPost; authorName: string; isMine: boolean; signedIn: boolean }) {
  const first = authorName.split(" ")[0];
  const by = post.wanted_by ? new Date(post.wanted_by + "T12:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }) : null;
  const facts = [post.wanted_budget_pence ? ["Budget", `Up to ${gbp(post.wanted_budget_pence)}`] : null, by ? ["Needed by", by] : null].filter(Boolean) as [string, string][];
  const matches = post.matches ?? [];
  const itemHref = (i: ShopItem) => (i.kind === "licence" && post.wanted_licence ? `${i.action.href}?licence=${post.wanted_licence}` : i.action.href);
  const itemPrice = (i: ShopItem) => {
    if (i.kind === "licence" && i.licence && post.wanted_licence && i.licence[post.wanted_licence as keyof typeof i.licence] != null) return gbp(i.licence[post.wanted_licence as keyof typeof i.licence]!);
    return i.free ? "Free" : i.pricePence !== null ? `${i.priceFrom ? "from " : ""}${gbp(i.pricePence)}` : "";
  };
  return (
    <div className="mt-3 space-y-3">
      <div className="rounded-xl border border-gray-100 dark:border-zinc-800 bg-gray-50 dark:bg-zinc-800/50 p-3 space-y-2">
        <p><span className="rounded-full bg-emerald-600 px-2.5 py-0.5 text-xs font-bold text-white">{wantedLabel(post.wanted_kind, post.wanted_licence)}</span></p>
        {facts.length > 0 && (
          <dl className="grid grid-cols-2 gap-2 text-xs">
            {facts.map(([k, v]) => <div key={k}><dt className="font-bold uppercase tracking-wide text-gray-500 text-[10px]">{k}</dt><dd className="font-semibold text-gray-900 dark:text-white">{v}</dd></div>)}
          </dl>
        )}
        {!isMine && <MessageAuthor authorId={post.author_id} first={first} signedIn={signedIn} button="Send an offer" start={`Hi ${first}, I saw you're looking for ${wantedPhrase(post.wanted_kind, post.wanted_licence)}${post.wanted_budget_pence ? ` (up to ${gbp(post.wanted_budget_pence)})` : ""}. I can offer: `} />}
      </div>
      {matches.length > 0 && (
        <div>
          <p className="text-xs font-bold text-gray-700 dark:text-gray-300">{isMine ? "Already on GRID and in your budget" : "Already on GRID and in budget"}</p>
          <div className="mt-1 flex gap-2 overflow-x-auto pb-1">
            {matches.map((i) => (
              <Link key={i.id} href={itemHref(i)} className="flex-shrink-0 max-w-[220px] rounded-lg border border-gray-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 hover:border-emerald-500">
                <span className="block text-xs font-bold text-gray-900 dark:text-white truncate">{i.title}</span>
                <span className="block text-[11px] text-gray-500 truncate">{[i.label, itemPrice(i), i.proof].filter(Boolean).join(" · ")}</span>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
