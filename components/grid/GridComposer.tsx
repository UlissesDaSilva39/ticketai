"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { kindOf, uploadMedia, validateAudio, validateFile, type MediaKind, type UploadedMedia } from "./media";
import { AiWriter, AtSign, AudienceWhen, BoostToggle, SellPanel, type SellPick, RemixPanel, type RemixPick, emptyLooking, emptyPoll, emptyRelease, GenrePicker, Hash, LookingPanel, PeoplePicker, PollPanel, ReleasePanel, TYPE_HINT, TypeChips, type LookingDetails, type PollDetails, type ReleaseDetails } from "./ComposerExtras";
import { embedFor, POST_TYPES, type PostType } from "@/lib/posts/kinds";

// Post types offered in the box (more are added as they're switched on).
const COMPOSER_TYPES: PostType[] = ["update", "release", "gig", "looking_for", "poll", "sell", "remix"];

export type ShareableEvent = {
  id: string;
  title: string;
  start_date: string;
  venue_name: string | null;
  venue_city: string | null;
  hero_image: string | null;
};

export function eventDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

interface Pending {
  id: string;
  file: File;
  kind: MediaKind;
  previewUrl: string;
}

// A post as saved in the database (returned by /api/posts/create).
export interface SavedPost {
  id: string;
  author_id: string;
  body: string | null;
  image_url: string | null;
  video_url: string | null;
  audio_url: string | null;
  audio_title?: string | null;
  audio_artist?: string | null;
  event_id?: string | null;
  event?: ShareableEvent | null;
  like_count: number | null;
  comment_count: number | null;
  share_count: number | null;
  created_at: string;
}

// A post holds one photo or one video (posts.image_url / posts.video_url).
const MAX_FILES = 1;
const MAX_TEXT = 2000;

// Drafts are kept in this browser: the text and a shared event. Photos and audio
// files can't be stored, so they need re-attaching when a draft is reopened.
type Draft = { id: string; text: string; event: ShareableEvent | null; savedAt: string };
const AUTOSAVE_KEY = "grid:composer-autosave";
const DRAFTS_KEY = "grid:post-drafts";
const MAX_DRAFTS = 20;
function readJSON<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function writeJSON(key: string, value: unknown) {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage unavailable (private window): drafts just aren't kept */
  }
}
const savedWhen = (iso: string) => {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
};

interface GridComposerProps {
  userInitial?: string;
  userName?: string;
  userAvatar?: string | null;
  onPublished?: (post: SavedPost) => void;
  onAudioClick?: () => void;
  onEventClick?: () => void;
  audioIcon?: ReactNode;
  eventIcon?: ReactNode;
  /** The member's plan, for Boost. */
  tier?: "free" | "pro" | "premium";
}

export default function GridComposer({
  userInitial = "",
  userName = "You",
  userAvatar = null,
  onPublished,
  onAudioClick,
  onEventClick,
  audioIcon,
  eventIcon,
  tier = "free",
}: GridComposerProps) {
  const [postType, setPostType] = useState<PostType>("update");
  const [release, setRelease] = useState<ReleaseDetails>(emptyRelease);
  const [looking, setLooking] = useState<LookingDetails>(emptyLooking);
  const [poll, setPoll] = useState<PollDetails>(emptyPoll);
  const [audience, setAudience] = useState("everyone");
  const [sell, setSell] = useState<SellPick>(null);
  const [remix, setRemix] = useState<RemixPick>(null);
  const [when, setWhen] = useState("");
  const [genres, setGenres] = useState<string[]>([]);
  const [showGenres, setShowGenres] = useState(false);
  const [tagging, setTagging] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [boost, setBoost] = useState(false);
  const [text, setText] = useState("");
  const [pending, setPending] = useState<Pending[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [audio, setAudio] = useState<{ file: File; title: string } | null>(null);
  const [event, setEvent] = useState<ShareableEvent | null>(null);
  const [pickingEvent, setPickingEvent] = useState(false);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [showDrafts, setShowDrafts] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [autosaved, setAutosaved] = useState(false);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const audioRef = useRef<HTMLInputElement>(null);
  const pendingRef = useRef(pending);
  pendingRef.current = pending;

  useEffect(() => () => pendingRef.current.forEach((p) => URL.revokeObjectURL(p.previewUrl)), []);

  // "Share in a post" from GRID Remix opens the post box on Remix with that track picked.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const item = q.get("item");
    if (q.get("compose") !== "remix") return;
    const t = setTimeout(() => {
      setPostType("remix");
      if (item && /^[0-9a-f-]{36}$/i.test(item)) setRemix({ id: item, title: "" });
    }, 0);
    return () => clearTimeout(t);
  }, []);

  // Bring back what was being written (if the page was closed) and the saved drafts.
  useEffect(() => {
    const t = setTimeout(() => {
      const a = readJSON<{ text: string; event: ShareableEvent | null } | null>(AUTOSAVE_KEY, null);
      if (a?.text || a?.event) {
        setText(a.text ?? "");
        setEvent(a.event ?? null);
        setNote("We kept what you were writing.");
      }
      setDrafts(readJSON<Draft[]>(DRAFTS_KEY, []));
    }, 0);
    return () => clearTimeout(t);
  }, []);

  // Save as you type (after a short pause), so nothing is lost.
  useEffect(() => {
    const t = setTimeout(() => {
      if (text.trim() || event) {
        writeJSON(AUTOSAVE_KEY, { text, event });
        setAutosaved(true);
      } else {
        writeJSON(AUTOSAVE_KEY, null);
        setAutosaved(false);
      }
    }, 600);
    return () => clearTimeout(t);
  }, [text, event]);

  // Grow the writing box with the text.
  useEffect(() => {
    const el = textRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 360)}px`;
  }, [text]);

  function saveDraft() {
    if (!text.trim() && !event) return;
    const next = [{ id: crypto.randomUUID(), text, event, savedAt: new Date().toISOString() }, ...drafts].slice(0, MAX_DRAFTS);
    setDrafts(next);
    writeJSON(DRAFTS_KEY, next);
    setText("");
    setEvent(null);
    writeJSON(AUTOSAVE_KEY, null);
    setNote(pending.length || audio ? "Draft saved. Photos and audio aren't kept in drafts: attach them again when you publish." : "Draft saved. Open Drafts to finish it later.");
    pending.forEach((p) => URL.revokeObjectURL(p.previewUrl));
    setPending([]);
    setAudio(null);
  }

  function openDraft(d: Draft) {
    if ((text.trim() || event) && !window.confirm("Replace what you're writing now with this draft?")) return;
    setText(d.text);
    setEvent(d.event);
    const next = drafts.filter((x) => x.id !== d.id);
    setDrafts(next);
    writeJSON(DRAFTS_KEY, next);
    setShowDrafts(false);
    setNote("Draft opened. Publish it, or save it again for later.");
    setTimeout(() => textRef.current?.focus(), 0);
  }

  function deleteDraft(id: string) {
    const next = drafts.filter((x) => x.id !== id);
    setDrafts(next);
    writeJSON(DRAFTS_KEY, next);
  }

  async function addFiles(files: FileList) {
    setError(null);
    const added: Pending[] = [];
    for (const file of Array.from(files)) {
      if (pendingRef.current.length + added.length >= MAX_FILES) {
        setError("You can attach one photo or one video per post.");
        break;
      }
      const problem = await validateFile(file);
      if (problem) {
        setError(problem);
        continue;
      }
      added.push({ id: crypto.randomUUID(), file, kind: kindOf(file) as MediaKind, previewUrl: URL.createObjectURL(file) });
    }
    if (added.length) setPending((prev) => [...prev, ...added]);
  }

  function remove(id: string) {
    setPending((prev) => {
      const hit = prev.find((p) => p.id === id);
      if (hit) URL.revokeObjectURL(hit.previewUrl);
      return prev.filter((p) => p.id !== id);
    });
    setError(null);
  }

  function pickAudio(file: File) {
    const problem = validateAudio(file);
    if (problem) return setError(problem);
    setError(null);
    setAudio({ file, title: file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").slice(0, 120) });
  }

  const linkOk = !release.link.trim() || !!embedFor(release.link);
  const hasContent = text.trim().length > 0 || pending.length > 0 || !!audio || !!event || (postType === "release" && !!release.link.trim()) || (postType === "sell" && !!sell) || (postType === "remix" && !!remix);
  const typeReady =
    postType === "release" ? linkOk && (!!audio || !!release.link.trim()) :
    postType === "gig" ? !!event :
    postType === "looking_for" ? looking.roles.length > 0 && text.trim().length > 0 :
    postType === "poll" ? text.trim().length > 0 && poll.options.filter((o) => o.trim()).length >= 2 :
    postType === "sell" ? !!sell :
    postType === "remix" ? !!remix :
    true;
  const canPublish = hasContent && typeReady && text.length <= MAX_TEXT && !busy && (!audio || audio.title.trim().length > 0);
  const expanded = postType !== "update" || text.trim().length > 0 || pending.length > 0 || !!audio || !!event || showGenres;
  const scheduled = !!when;
  const publicNow = audience === "everyone" && !scheduled;
  const publishLabel = scheduled ? "Schedule" : postType === "release" ? "Release it" : postType === "gig" ? "Post gig" : postType === "poll" ? "Post poll" : postType === "looking_for" ? "Post" : postType === "sell" ? "Post for sale" : postType === "remix" ? "Post" : "Publish";

  function chooseType(t: PostType) {
    setPostType(t);
    setError(null);
    if (t === "gig" && !event) {
      if (onEventClick) onEventClick();
      else setPickingEvent(true);
    }
    setTimeout(() => textRef.current?.focus(), 0);
  }

  function insertAtCursor(snippet: string) {
    const el = textRef.current;
    const at = el ? el.selectionStart ?? text.length : text.length;
    const before = text.slice(0, at);
    const pad = before && !/\s$/.test(before) ? " " : "";
    const next = (before + pad + snippet + " " + text.slice(at)).slice(0, MAX_TEXT);
    setText(next);
    setTimeout(() => {
      el?.focus();
      const pos = (before + pad + snippet + " ").length;
      el?.setSelectionRange(pos, pos);
    }, 0);
  }

  async function publish() {
    if (!canPublish) return;
    setBusy(true);
    setError(null);
    try {
      // 1) upload the photo/video (if any) to Supabase Storage
      const media: UploadedMedia[] = await Promise.all([
        ...pending.map((p) => uploadMedia(p.file)),
        ...(audio ? [uploadMedia(audio.file)] : []),
      ]);
      const image = media.find((m) => m.kind === "image");
      const video = media.find((m) => m.kind === "video");
      const track = media.find((m) => m.kind === "audio");

      // 2) save the post
      const res = await fetch("/api/posts/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          body: text.trim(),
          image_url: image?.url ?? null,
          video_url: video?.url ?? null,
          audio_url: track?.url ?? null,
          audio_title: audio?.title.trim() || null,
          audio_artist: track ? userName : null,
          event_id: event?.id ?? null,
          post_type: postType,
          link_url: postType === "release" && release.link.trim() ? release.link.trim() : null,
          credits: postType === "release" ? release.credits.trim() || null : null,
          release_date: postType === "release" ? release.date || null : null,
          cta_kind: postType === "release" ? release.cta : postType === "gig" && event ? "tickets" : null,
          cta_url: postType === "release" ? release.ctaUrl.trim() || null : null,
          tags: genres,
          audience,
          publish_at: when ? new Date(when).toISOString() : null,
          ...(postType === "looking_for" ? { looking_roles: looking.roles, looking_where: looking.where, looking_when: looking.when, looking_budget: looking.budget } : {}),
          ...(postType === "sell" && sell ? { item_kind: sell.kind, item_id: sell.id } : {}),
          ...(postType === "remix" && remix ? { item_kind: "remix", item_id: remix.id } : {}),
          ...(postType === "poll" ? { poll_options: poll.options.map((o) => o.trim()).filter(Boolean), poll_days: poll.days } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.post) throw new Error(data.error || "Could not publish. Try again.");

      pending.forEach((p) => URL.revokeObjectURL(p.previewUrl));
      setPending([]);
      setText("");
      writeJSON(AUTOSAVE_KEY, null);
      setAutosaved(false);
      setNote(null);
      setAudio(null);
      const sharedEvent = event;
      setEvent(null);
      setPostType("update");
      setRelease(emptyRelease);
      setLooking(emptyLooking);
      const wasScheduled = when ? new Date(when) : null;
      setAudience("everyone");
      setWhen("");
      if (wasScheduled) setNote(`Scheduled for ${wasScheduled.toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}. Only you can see it until then.`);
      setPoll(emptyPoll);
      setSell(null);
      setRemix(null);
      setGenres([]);
      setShowGenres(false);
      // Boost (Premium): pin the new post for 24 hours.
      let boosted = false;
      if (boost && tier === "premium" && publicNow) {
        const b = await fetch(`/api/posts/${data.post.id}/boost`, { method: "POST", credentials: "include" }).catch(() => null);
        boosted = !!b?.ok;
        if (!boosted) setNote("Published. The boost didn't go through: you can boost it from the post's menu.");
      }
      setBoost(false);
      onPublished?.({ ...(data.post as SavedPost), event: sharedEvent, ...(boosted ? { boosted: true } : {}) } as SavedPost);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not publish. Try again.");
    } finally {
      setBusy(false);
    }
  }

  // Drafts, Save draft and Publish: beside the tools when the box is small, on the bottom row once it opens up.
  const actions = (
    <div className="flex items-center gap-2 ml-auto">
      {drafts.length > 0 && (
        <button type="button" onClick={() => setShowDrafts((v) => !v)} aria-expanded={showDrafts} className="text-sm font-semibold text-gray-600 dark:text-gray-400 hover:text-emerald-600 px-2 py-1.5 rounded-md">
          Drafts ({drafts.length})
        </button>
      )}
      {(text.trim() || event) && !busy && (
        <button type="button" onClick={saveDraft} className="whitespace-nowrap text-sm font-semibold text-emerald-700 dark:text-emerald-400 border border-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-900/20 px-4 py-2 rounded-md transition-colors">
          Save draft
        </button>
      )}
      <button
        type="button"
        disabled={!canPublish}
        onClick={publish}
        className="whitespace-nowrap bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-bold px-6 py-2 rounded-md transition-colors"
      >
        {busy ? "Publishing..." : publishLabel}
      </button>
    </div>
  );

  const toolBtn =
    "text-sm font-semibold text-gray-600 dark:text-gray-400 hover:text-emerald-600 hover:bg-emerald-50 px-3 py-1.5 rounded-md flex items-center gap-2 transition-colors";

  return (
    <>
      <div className="bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 p-4 shadow-sm">
        <div className="flex items-start gap-3">
          {userAvatar ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={userAvatar} alt={userName} className="w-12 h-12 rounded-full object-cover flex-shrink-0" />
          ) : (
            <div className="w-12 h-12 rounded-full bg-emerald-600 text-white grid place-items-center font-bold flex-shrink-0">
              {userInitial}
            </div>
          )}
          <div className="flex-1 min-w-0">
            <textarea
              ref={textRef}
              id="composer-text"
              rows={1}
              maxLength={MAX_TEXT}
              aria-label="Write a post"
              placeholder={TYPE_HINT[postType]}
              className={`w-full resize-none overflow-hidden bg-gray-50 dark:bg-zinc-800 border border-gray-200 dark:border-zinc-700 px-5 py-3 text-sm leading-6 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 transition-all ${text.includes("\n") || text.length > 70 ? "rounded-2xl" : "rounded-full"}`}
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setNote(null);
              }}
              onKeyDown={(e) => {
                // Ctrl/Cmd + Enter publishes.
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                  e.preventDefault();
                  void publish();
                }
              }}
            />
            {(text.length > 0 || autosaved || note) && (
              <div className="mt-1 px-2 flex items-center justify-between gap-2 text-[11px] text-gray-500">
                <span role="status">{note ?? (autosaved ? "Saved on this device as you type" : "")}</span>
                {text.length > 0 && <span className={text.length > MAX_TEXT - 100 ? "text-amber-600 font-semibold" : ""}>{text.length}/{MAX_TEXT}</span>}
              </div>
            )}

            <div className="mt-3">
              <TypeChips value={postType} onChange={chooseType} types={POST_TYPES.filter((t) => COMPOSER_TYPES.includes(t.id)).map((t) => ({ id: t.id, label: t.label }))} />
            </div>
            {postType === "release" && <ReleasePanel value={release} onChange={setRelease} hasAudio={!!audio} />}
            {postType === "looking_for" && <LookingPanel value={looking} onChange={setLooking} />}
            {postType === "poll" && <PollPanel value={poll} onChange={setPoll} />}
            {postType === "sell" && <SellPanel value={sell} onChange={setSell} tier={tier} />}
            {postType === "remix" && <RemixPanel value={remix} onChange={setRemix} />}
            {postType === "gig" && !event && (
              <p className="mt-3 rounded-lg bg-emerald-50/60 dark:bg-emerald-900/20 border border-emerald-100 dark:border-emerald-900 px-3 py-2 text-xs text-emerald-900 dark:text-emerald-200">
                Pick your event with <b>Event</b> below: your post gets a <b>Get tickets</b> button.
              </p>
            )}
            {(showGenres || postType === "release") && <GenrePicker value={genres} onChange={setGenres} />}

            {pending.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {pending.map((p) => (
                  <div
                    key={p.id}
                    className="relative h-24 w-24 overflow-hidden rounded-lg border border-gray-200 bg-gray-100 dark:border-zinc-700 dark:bg-zinc-800"
                  >
                    {p.kind === "image" ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={p.previewUrl} alt={p.file.name} className="h-full w-full object-cover" />
                    ) : (
                      <video src={p.previewUrl} muted playsInline className="h-full w-full object-cover" />
                    )}
                    {p.kind === "video" && (
                      <span className="absolute bottom-1 left-1 rounded bg-black/65 px-1.5 text-[10px] font-semibold text-white">
                        VIDEO
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => remove(p.id)}
                      aria-label={"Remove " + p.file.name}
                      className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/65 text-sm leading-none text-white hover:bg-black/85"
                    >
                      &times;
                    </button>
                  </div>
                ))}
              </div>
            )}

            {audio && (
              <div className="mt-3 flex items-center gap-3 rounded-lg border border-gray-200 dark:border-zinc-700 bg-gray-50 dark:bg-zinc-800 p-3">
                <span aria-hidden="true" className="text-emerald-600 text-lg">&#9835;</span>
                <div className="flex-1 min-w-0">
                  <label className="block text-[11px] font-bold uppercase tracking-wide text-gray-500">Track title</label>
                  <input
                    value={audio.title}
                    maxLength={120}
                    onChange={(e) => setAudio({ ...audio, title: e.target.value })}
                    className="w-full bg-transparent text-sm font-semibold text-gray-900 dark:text-white focus:outline-none border-b border-transparent focus:border-emerald-500"
                  />
                  <p className="text-[11px] text-gray-500 truncate">{audio.file.name} · {(audio.file.size / 1024 / 1024).toFixed(1)} MB</p>
                </div>
                <button type="button" onClick={() => setAudio(null)} aria-label="Remove track" className="h-6 w-6 rounded-full bg-black/60 text-white text-sm leading-none hover:bg-black/80">
                  &times;
                </button>
              </div>
            )}

            {event && (
              <div className="mt-3 flex items-center gap-3 rounded-lg border border-gray-200 dark:border-zinc-700 bg-gray-50 dark:bg-zinc-800 p-3">
                <span aria-hidden="true" className="text-emerald-600 text-lg">&#128197;</span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-gray-900 dark:text-white truncate">{event.title}</p>
                  <p className="text-[11px] text-gray-500 truncate">
                    {eventDate(event.start_date)}
                    {event.venue_name ? ` · ${event.venue_name}` : ""}
                    {event.venue_city ? `, ${event.venue_city}` : ""}
                  </p>
                </div>
                <button type="button" onClick={() => setEvent(null)} aria-label="Remove event" className="h-6 w-6 rounded-full bg-black/60 text-white text-sm leading-none hover:bg-black/80">
                  &times;
                </button>
              </div>
            )}

            {error && (
              <p role="alert" className="mt-2 text-xs text-red-600">
                {error}
              </p>
            )}

            <div className="flex justify-between items-center mt-3">
              <div className="flex gap-2 flex-wrap">
                <button type="button" className={toolBtn} onClick={() => fileRef.current?.click()}>
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M4 16l4-4a3 3 0 014 0l4 4m-2-2l1-1a3 3 0 014 0l2 2M4 6a2 2 0 012-2h12a2 2 0 012 2v12a2 2 0 01-2 2H6a2 2 0 01-2-2V6zm10 2.5h.01" />
                  </svg>{" "}
                  Photo / video
                </button>
                <button type="button" className={toolBtn} onClick={() => (onAudioClick ? onAudioClick() : audioRef.current?.click())}>
                  {audioIcon ?? (
                    <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z" />
                    </svg>
                  )}{" "}
                  Audio
                </button>
                <button type="button" className={toolBtn} onClick={() => (onEventClick ? onEventClick() : setPickingEvent(true))}>
                  {eventIcon ?? (
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                    </svg>
                  )}{" "}
                  Event
                </button>
                {expanded && (
                  <>
                    <button type="button" className={toolBtn} onClick={() => setTagging(true)}>
                      <AtSign className="w-4 h-4" aria-hidden="true" /> Tag
                    </button>
                    <button type="button" className={toolBtn} aria-pressed={showGenres || postType === "release"} onClick={() => setShowGenres((v) => !v)}>
                      <Hash className="w-4 h-4" aria-hidden="true" /> Genre
                    </button>
                  </>
                )}
              </div>
              {!expanded && actions}
            </div>
            {expanded && (
              <div className="mt-3 pt-3 border-t border-gray-100 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
                <button type="button" onClick={() => setAiOpen(true)} className="inline-flex items-center gap-1.5 rounded-md bg-emerald-50 dark:bg-emerald-900/20 px-3 py-2 text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-100">
                  <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2l1.9 5.8L20 9.7l-5 3.6L16.9 20 12 16.3 7.1 20 9 13.3 4 9.7l6.1-1.9z" /></svg>
                  Write it for me
                </button>
                <AudienceWhen audience={audience} onAudience={setAudience} when={when} onWhen={setWhen} />
                {publicNow ? <BoostToggle tier={tier} on={boost} onChange={setBoost} /> : <span className="text-[11px] text-gray-500">Boost is for posts to Everyone, posted now.</span>}
                {actions}
              </div>
            )}
            {showDrafts && drafts.length > 0 && (
              <div className="mt-3 rounded-xl border border-gray-200 dark:border-zinc-700 bg-gray-50 dark:bg-zinc-800/60 p-2" aria-label="Your drafts">
                <p className="px-2 pt-1 pb-2 text-xs font-bold uppercase tracking-wide text-gray-500">Your drafts · saved on this device</p>
                <ul className="space-y-1">
                  {drafts.map((d) => (
                    <li key={d.id} className="flex items-center gap-2 rounded-lg bg-white dark:bg-zinc-900 px-3 py-2">
                      <button type="button" onClick={() => openDraft(d)} className="flex-1 min-w-0 text-left">
                        <span className="block text-sm text-gray-900 dark:text-white truncate">{d.text.trim() || (d.event ? `Event: ${d.event.title}` : "Untitled draft")}</span>
                        <span className="block text-[11px] text-gray-500">Saved {savedWhen(d.savedAt)}{d.event ? ` · with event` : ""}</span>
                      </button>
                      <button type="button" onClick={() => openDraft(d)} className="text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:underline">Continue</button>
                      <button type="button" onClick={() => window.confirm("Delete this draft?") && deleteDraft(d.id)} aria-label="Delete draft" className="text-xs font-semibold text-gray-400 hover:text-red-600">Delete</button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
        <input
          ref={fileRef}
          type="file"
          hidden
          accept="image/jpeg,image/png,image/webp,image/gif,image/avif,video/mp4,video/webm,video/quicktime"
          onChange={(e) => {
            if (e.target.files?.length) void addFiles(e.target.files);
            e.target.value = "";
          }}
        />
        <input
          ref={audioRef}
          type="file"
          hidden
          accept="audio/mpeg,audio/wav,audio/x-wav,audio/mp4,audio/x-m4a,audio/aac,audio/ogg,audio/flac,.mp3,.wav,.m4a,.aac,.ogg,.flac"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) pickAudio(f);
            e.target.value = "";
          }}
        />
      </div>

      {tagging && (
        <PeoplePicker
          onClose={() => setTagging(false)}
          onPick={(u) => {
            setTagging(false);
            insertAtCursor("@" + u);
          }}
        />
      )}
      {aiOpen && (
        <AiWriter
          start={text}
          onClose={() => setAiOpen(false)}
          onUse={(t) => {
            setAiOpen(false);
            setText(t);
            setNote("Written by the assistant: check it, then publish.");
          }}
        />
      )}
      {pickingEvent && (
        <EventPicker
          onClose={() => setPickingEvent(false)}
          onPick={(ev) => {
            setEvent(ev);
            setPickingEvent(false);
          }}
        />
      )}
    </>
  );
}

function EventPicker({ onClose, onPick }: { onClose: () => void; onPick: (e: ShareableEvent) => void }) {
  const [q, setQ] = useState("");
  const [events, setEvents] = useState<ShareableEvent[] | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      fetch("/api/events/shareable?q=" + encodeURIComponent(q), { credentials: "include", cache: "no-store" })
        .then((r) => (r.ok ? r.json() : { events: [] }))
        .then((d) => setEvents(d.events ?? []))
        .catch(() => setEvents([]));
    }, 250);
    return () => clearTimeout(t);
  }, [q]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-labelledby="pick-event-title">
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-zinc-900 p-5 shadow-xl">
        <div className="flex items-center justify-between">
          <h2 id="pick-event-title" className="text-lg font-bold text-gray-900 dark:text-white">Share an event</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="text-gray-500 text-xl leading-none">&times;</button>
        </div>
        <input
          autoFocus
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search events, venues or cities"
          aria-label="Search events"
          className="mt-3 w-full rounded-lg border border-gray-300 dark:border-zinc-700 bg-gray-50 dark:bg-zinc-800 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
        />
        <ul className="mt-3 max-h-80 overflow-y-auto space-y-1">
          {events === null ? (
            <li className="p-3 text-sm text-gray-500">Loading…</li>
          ) : events.length === 0 ? (
            <li className="p-3 text-sm text-gray-500">No upcoming events{q ? ` matching “${q}”` : ""}.</li>
          ) : (
            events.map((ev) => (
              <li key={ev.id}>
                <button
                  type="button"
                  onClick={() => onPick(ev)}
                  className="w-full flex items-center gap-3 rounded-lg p-2 text-left hover:bg-emerald-50 dark:hover:bg-zinc-800"
                >
                  {ev.hero_image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={ev.hero_image} alt="" className="h-10 w-10 rounded object-cover flex-shrink-0" />
                  ) : (
                    <span className="h-10 w-10 rounded bg-emerald-100 text-emerald-800 grid place-items-center flex-shrink-0">&#128197;</span>
                  )}
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-gray-900 dark:text-white truncate">{ev.title}</span>
                    <span className="block text-xs text-gray-500 truncate">
                      {eventDate(ev.start_date)}
                      {ev.venue_city ? ` · ${ev.venue_city}` : ""}
                    </span>
                  </span>
                </button>
              </li>
            ))
          )}
        </ul>
      </div>
    </div>
  );
}