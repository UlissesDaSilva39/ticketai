"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AtSign, Check, Copy, Disc3, Download, Image as ImageIcon, Layers, Loader2, Music2, Pause, Play, Send, Share2, ShieldCheck, ShoppingBag, Sparkles, Trophy, Users, Video } from "lucide-react";
import { CLIP_LENGTHS, PLACES, TEMPLATES, bestWindow, xIntent, type Place, type Template } from "@/lib/create/core";
import { canvasBlob, clipWav, decode, download, drawCard, levels as getLevels, loadImage, makeVideo, slug, videoFormat, type CardInfo } from "./media";
import { uploadMedia } from "@/components/grid/media";

type Song = { id: string; title: string; bpm: number | null; key: string | null; genre: string | null; compose: boolean; signed: boolean; writers: { id: string; name: string }[]; teasers: { allowed: string[]; waiting: string[] }; parts: { id: string; part: string; title: string; version: number }[] };
type Listing = { id: string; title: string; kind: string; price: string; cover: string | null };
type Sources = {
  me: { name: string; username: string | null; avatar: string | null; genre: string | null; gridLink: string | null };
  songs: Song[];
  listings: Listing[];
  milestones: { key: string; label: string }[];
  socials: { instagram?: string | null; tiktok?: string | null; x?: string | null; allow_tagging?: boolean };
};
type Draft = { id: string; template: Template; source_kind: string; source_id: string; clip_start: number; clip_len: number; captions: Record<Place, string>; shared_to: string[]; post_id: string | null; updated_at: string };
type Pick = { kind: "song" | "part" | "listing" | "milestone"; id: string; songId?: string };

const ICON: Record<Template, typeof Music2> = { finished: Music2, stems: Layers, drop: ShoppingBag, out_now: Disc3, milestone: Trophy, collab: Users };
const card = "bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 shadow-sm";
const pill = "rounded-full border border-gray-300 dark:border-zinc-700 text-xs font-bold px-3 py-1.5 hover:border-emerald-500 disabled:opacity-50";
const BARS = 120;
const fmtT = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const SHARE_LABEL: Record<string, string> = { grid: "posted on GRID", share: "shared from your phone", instagram: "kit for Instagram", tiktok: "kit for TikTok", x: "opened X", download: "downloaded" };

export default function CreateStudio() {
  const sp = useSearchParams();
  const [src, setSrc] = useState<Sources | null>(null);
  const [template, setTemplate] = useState<Template>((TEMPLATES.find((t) => t.id === sp.get("template"))?.id as Template) ?? "finished");
  const [pick, setPick] = useState<Pick | null>(null);
  const [looking, setLooking] = useState("a vocalist");
  const [audio, setAudio] = useState<{ status: "idle" | "loading" | "ready" | "blocked" | "none" | "error"; buf?: AudioBuffer; levels?: number[]; note?: string }>({ status: "idle" });
  const [start, setStart] = useState(0);
  const [len, setLen] = useState<number>(20);
  const [playing, setPlaying] = useState(false);
  const [caps, setCaps] = useState<Record<Place, string> | null>(null);
  const [place, setPlace] = useState<Place>("instagram");
  const [capBusy, setCapBusy] = useState(false);
  const [aiNote, setAiNote] = useState("");
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [video, setVideo] = useState<{ file: File; url: string } | null>(null);
  const [making, setMaking] = useState(-1);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string; href?: string } | null>(null);
  const [draftId, setDraftId] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [copied, setCopied] = useState<string>("");
  const tallRef = useRef<HTMLCanvasElement>(null);
  const squareRef = useRef<HTMLCanvasElement>(null);
  const player = useRef<{ ac: AudioContext; src: AudioBufferSourceNode } | null>(null);

  // Load what can be shared, and preselect from the link (?song=, ?part=, ?listing=, ?milestone=).
  useEffect(() => {
    fetch("/api/create/sources", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: Sources | null) => {
        if (!d) return;
        setSrc(d);
        const song = sp.get("song"), part = sp.get("part"), listing = sp.get("listing"), ms = sp.get("milestone");
        if (part) {
          const s = d.songs.find((x) => x.parts.some((p) => p.id === part));
          if (s) setPick({ kind: "part", id: part, songId: s.id });
        } else if (song && d.songs.some((x) => x.id === song)) setPick({ kind: "song", id: song });
        else if (listing && d.listings.some((x) => x.id === listing)) setPick({ kind: "listing", id: listing });
        else if (ms && d.milestones.some((x) => x.key === ms)) setPick({ kind: "milestone", id: ms });
      })
      .catch(() => undefined);
    fetch("/api/create/drafts", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { drafts: [] }))
      .then((d) => setDrafts(d.drafts ?? []))
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const song = useMemo(() => (pick?.kind === "song" ? src?.songs.find((s) => s.id === pick.id) : pick?.kind === "part" ? src?.songs.find((s) => s.id === pick.songId) : undefined) ?? null, [pick, src]);
  const part = pick?.kind === "part" ? song?.parts.find((p) => p.id === pick.id) ?? null : null;
  const listing = pick?.kind === "listing" ? src?.listings.find((l) => l.id === pick.id) ?? null : null;
  const milestone = pick?.kind === "milestone" ? src?.milestones.find((m) => m.key === pick.id) ?? null : null;

  // What each template can be made from.
  const options = useMemo(() => {
    if (!src) return [] as { pick: Pick; label: string; sub: string }[];
    if (template === "drop") return src.listings.map((l) => ({ pick: { kind: "listing" as const, id: l.id }, label: l.title, sub: `${l.kind === "merch" ? "Merch" : l.kind === "beat" ? "Beat" : "Pack"} · ${l.price}` }));
    if (template === "milestone") return src.milestones.map((m) => ({ pick: { kind: "milestone" as const, id: m.key }, label: m.label, sub: "Reached on GRID" }));
    if (template === "stems") return src.songs.flatMap((s) => s.parts.map((p) => ({ pick: { kind: "part" as const, id: p.id, songId: s.id }, label: `${s.title}: ${p.part}`, sub: `v${p.version} · ${p.title}` })));
    const list = template === "finished" ? src.songs.filter((s) => s.signed || s.writers.length <= 1) : src.songs;
    return list.map((s) => ({ pick: { kind: "song" as const, id: s.id }, label: s.title, sub: [s.compose ? "Compose Room" : "Writers Room", s.bpm ? `${s.bpm} BPM` : null, s.key, s.signed ? "split signed" : null].filter(Boolean).join(" · ") }));
  }, [src, template]);

  // Load and decode the audio for the chosen music.
  useEffect(() => {
    let alive = true;
    (async () => {
      await Promise.resolve();
      if (!alive) return;
      setVideo(null);
      if (!pick || pick.kind === "milestone") return setAudio({ status: pick ? "none" : "idle" });
      setAudio({ status: "loading" });
      const r = await fetch("/api/create/audio", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: pick.kind, id: pick.id }) }).catch(() => null);
      const d = r ? await r.json().catch(() => ({})) : {};
      if (!alive) return;
      if (r?.status === 403) return setAudio({ status: "blocked", note: d.error });
      if (!r?.ok || !d.url) return setAudio({ status: "none", note: "No audio to clip yet: you can still share the card." });
      try {
        const buf = await decode(d.url);
        if (!alive) return;
        const lv = getLevels(buf, Math.max(BARS, Math.round(buf.duration * 4)));
        const best = bestWindow(lv, buf.duration / lv.length, 20);
        setStart(Math.min(best, Math.max(0, buf.duration - 20)));
        setLen(buf.duration < 20 ? Math.max(5, Math.floor(buf.duration)) : 20);
        setAudio({ status: "ready", buf, levels: lv });
      } catch {
        if (alive) setAudio({ status: "error", note: "Couldn't read that audio file. You can still share the card." });
      }
    })();
    return () => {
      alive = false;
    };
  }, [pick]);

  // Background picture: the product photo for a drop, otherwise the creator's photo.
  useEffect(() => {
    let alive = true;
    loadImage(listing?.cover ?? (pick ? src?.me.avatar : null)).then((img) => alive && setImage(img));
    return () => {
      alive = false;
    };
  }, [listing, pick, src]);

  const info: CardInfo | null = useMemo(() => {
    if (!src || !pick) return null;
    const kicker = TEMPLATES.find((t) => t.id === template)!.kicker;
    const names = song ? song.writers.map((w) => w.name).join(" · ") || src.me.name : src.me.name;
    const title = milestone ? milestone.label : listing ? listing.title : template === "collab" ? `Looking for ${looking || "a collaborator"}` : part ? `${song?.title}: ${part.part}` : song?.title ?? "";
    const chips = listing ? [listing.price] : [song?.bpm ? `${song.bpm} BPM` : "", song?.key ?? "", song?.genre ?? src.me.genre ?? ""];
    const footer = song?.compose ? "Made in GRID Compose Room" : src.me.username ? `On GRID · @${src.me.username}` : "On GRID";
    return { kicker, title, names, chips, footer, image };
  }, [src, pick, template, song, part, listing, milestone, looking, image]);

  const waveWindow = useMemo(() => {
    if (audio.status !== "ready" || !audio.buf || !audio.levels) return [] as number[];
    const lv = audio.levels;
    const per = audio.buf.duration / lv.length;
    const a = Math.floor(start / per), b = Math.min(lv.length, Math.ceil((start + len) / per));
    const slice = lv.slice(a, b);
    const step = Math.max(1, Math.floor(slice.length / 48));
    return slice.filter((_, i) => i % step === 0).slice(0, 48);
  }, [audio, start, len]);

  // Live previews.
  useEffect(() => {
    if (!info) return;
    const t = tallRef.current?.getContext("2d");
    if (t) drawCard(t, 360, 640, info, waveWindow.length ? waveWindow : Array.from({ length: 48 }, (_, i) => 0.25 + 0.2 * Math.abs(Math.sin(i * 0.5))));
    const q = squareRef.current?.getContext("2d");
    if (q) drawCard(q, 360, 360, info, waveWindow.length ? waveWindow : Array.from({ length: 48 }, (_, i) => 0.25 + 0.2 * Math.abs(Math.sin(i * 0.5))));
  }, [info, waveWindow]);

  // Captions for the chosen music.
  const fetchCaptions = useCallback(
    async (style?: string) => {
      if (!pick) return;
      setCapBusy(true);
      const r = await fetch("/api/create/captions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ template, kind: pick.kind, id: pick.id, partId: pick.kind === "part" ? pick.id : null, looking, style }) }).catch(() => null);
      const d = r ? await r.json().catch(() => ({})) : {};
      setCapBusy(false);
      if (r?.ok && d.captions) {
        setCaps(d.captions);
        setAiNote(d.limited ? "You've used today's AI captions: these are plain ones you can edit." : "");
      }
    },
    [pick, template, looking]
  );
  useEffect(() => {
    if (!pick) return;
    const t = setTimeout(() => void fetchCaptions(), 0);
    return () => clearTimeout(t);
  }, [pick, template]); // eslint-disable-line react-hooks/exhaustive-deps

  function stop() {
    try {
      player.current?.src.stop();
      void player.current?.ac.close();
    } catch {
      /* already stopped */
    }
    player.current = null;
    setPlaying(false);
  }
  function play() {
    if (playing) return stop();
    if (!audio.buf) return;
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ac = new Ctx();
    const s = ac.createBufferSource();
    s.buffer = audio.buf;
    s.connect(ac.destination);
    s.onended = () => setPlaying(false);
    s.start(0, start, len);
    player.current = { ac, src: s };
    setPlaying(true);
  }
  useEffect(() => () => {
    try {
      player.current?.src.stop();
      void player.current?.ac.close();
    } catch {
      /* already stopped */
    }
  }, []);

  function choose(p: Pick) {
    stop();
    setPick(p);
    setCaps(null);
    setDraftId(null);
    setMsg(null);
  }

  function setLength(n: number) {
    if (!audio.buf) return setLen(n);
    const l = Math.min(n, Math.floor(audio.buf.duration));
    setLen(l);
    setStart((s) => Math.min(s, Math.max(0, audio.buf!.duration - l)));
    setVideo(null);
  }

  function seek(e: React.MouseEvent<HTMLDivElement>) {
    if (!audio.buf) return;
    const r = e.currentTarget.getBoundingClientRect();
    const at = ((e.clientX - r.left) / r.width) * audio.buf.duration - len / 2;
    setStart(Math.round(Math.max(0, Math.min(audio.buf.duration - len, at)) * 10) / 10);
    setVideo(null);
  }

  async function saveDraft(sharedTo: string[] = [], postId?: string) {
    if (!pick) return null;
    const body = { id: draftId ?? undefined, template, sourceKind: pick.kind, sourceId: pick.id, clipStart: start, clipLen: len, captions: caps ?? {}, sharedTo, postId };
    const r = await fetch("/api/create/drafts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    if (!r?.ok) {
      setMsg({ ok: false, text: d.error || "Couldn't save." });
      return null;
    }
    setDraftId(d.id);
    if (pick.kind === "milestone") void fetch("/api/create/milestones", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key: pick.id }) });
    fetch("/api/create/drafts", { cache: "no-store" }).then((x) => x.json()).then((x) => setDrafts(x.drafts ?? [])).catch(() => undefined);
    return d.id as string;
  }

  const hasAudio = audio.status === "ready" && !!audio.buf;
  const name = slug(info?.title ?? "grid");

  async function ensureVideo(): Promise<File | null> {
    if (video) return video.file;
    if (!hasAudio || !info) return null;
    stop();
    setMaking(0);
    setMsg(null);
    try {
      const big = await Promise.all([loadImage(listing?.cover ?? src?.me.avatar)]);
      const { blob, ext } = await makeVideo(audio.buf!, start, len, { ...info, image: big[0] }, waveWindow, (p) => setMaking(p));
      const file = new File([blob], `${name}.${ext}`, { type: blob.type });
      setVideo({ file, url: URL.createObjectURL(blob) });
      if (ext === "webm") setMsg({ ok: true, text: "Your browser made a WebM video. GRID plays it; for Instagram and TikTok, Chrome, Edge or Safari make MP4." });
      return file;
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Couldn't make the video." });
      return null;
    } finally {
      setMaking(-1);
    }
  }

  async function cardFile(square = false): Promise<File | null> {
    if (!info) return null;
    const c = document.createElement("canvas");
    c.width = 1080;
    c.height = square ? 1080 : 1920;
    drawCard(c.getContext("2d")!, c.width, c.height, info, waveWindow);
    const b = await canvasBlob(c);
    return b ? new File([b], `${name}-${square ? "square" : "story"}.png`, { type: "image/png" }) : null;
  }

  async function copy(text: string, key: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      setTimeout(() => setCopied(""), 2000);
    } catch {
      setMsg({ ok: false, text: "Couldn't copy: select the caption and copy it yourself." });
    }
  }

  async function postOnGrid() {
    if (!caps) return;
    setBusy("grid");
    setMsg(null);
    try {
      const file = hasAudio ? await ensureVideo() : await cardFile(true);
      if (!file) throw new Error("Couldn't make the media.");
      const { url } = await uploadMedia(file);
      const media = file.type.startsWith("video/") ? { video_url: url } : { image_url: url };
      const tag = listing ? { post_type: "sell", item_kind: listing.kind === "merch" ? "merch" : "listing", item_id: listing.id } : {};
      let r = await fetch("/api/posts/create", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ body: caps.grid, ...media, ...tag }) });
      if (!r.ok && listing) r = await fetch("/api/posts/create", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ body: caps.grid, ...media }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.post?.id) throw new Error(d.error || "Couldn't post.");
      await saveDraft(["grid"], d.post.id);
      setMsg({ ok: true, text: "Posted on GRID.", href: `/post/${d.post.id}` });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Couldn't post." });
    } finally {
      setBusy("");
    }
  }

  const canShareFiles = typeof navigator !== "undefined" && !!navigator.canShare;
  async function shareToApps() {
    if (!caps) return;
    setBusy("share");
    setMsg(null);
    try {
      const file = hasAudio ? await ensureVideo() : await cardFile(false);
      if (!file) throw new Error("Couldn't make the media.");
      const caption = caps[place === "grid" ? "instagram" : place];
      await navigator.clipboard?.writeText(caption).catch(() => undefined);
      // iOS: share files on their own (with text, many apps drop the file).
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file] });
        await saveDraft(["share"]);
        setMsg({ ok: true, text: "Sent to the app. The caption is copied: paste it and publish." });
      } else {
        download(file, file.name);
        await saveDraft(["download"]);
        setMsg({ ok: true, text: "This browser can't open the share menu, so the file is downloaded and the caption copied." });
      }
    } catch (e) {
      if ((e as { name?: string })?.name !== "AbortError") setMsg({ ok: false, text: e instanceof Error ? e.message : "Couldn't share." });
    } finally {
      setBusy("");
    }
  }

  async function kit(p: "instagram" | "tiktok" | "x") {
    if (!caps) return;
    setBusy(p);
    try {
      if (p === "x") {
        window.open(xIntent(caps.x), "_blank", "noopener");
        await saveDraft(["x"]);
      } else {
        const file = hasAudio ? await ensureVideo() : await cardFile(false);
        if (file) download(file, file.name);
        await copy(caps[p], p);
        await saveDraft([p]);
        setMsg({ ok: true, text: `${p === "instagram" ? "Instagram" : "TikTok"} kit ready: the ${hasAudio ? "video" : "card"} is downloaded and the caption copied. Open the app, upload it, paste.` });
      }
    } finally {
      setBusy("");
    }
  }

  const fmt = typeof window !== "undefined" ? videoFormat() : null;
  const tpl = TEMPLATES.find((t) => t.id === template)!;

  return (
    <div className="bg-[#f4f2ee] dark:bg-black min-h-screen">
      <div className="mx-auto max-w-[1280px] px-4 py-6">
        <header className="mb-4">
          <p className="text-xs font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1.5"><Sparkles className="w-3.5 h-3.5" aria-hidden="true" /> Create content</p>
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 dark:text-white mt-1">Let people hear the music</h1>
          <p className="text-sm text-gray-600 dark:text-gray-400 mt-1 max-w-3xl">Turn your tracks, parts and drops into a clip, a card and captions. Post it on GRID and share it to Instagram, TikTok or X yourself. GRID never connects to your accounts or posts for you.</p>
        </header>
        {msg && (
          <p role={msg.ok ? "status" : "alert"} className={`mb-4 rounded-xl px-4 py-3 text-sm font-semibold ${msg.ok ? "bg-emerald-50 dark:bg-emerald-900/30 text-emerald-900 dark:text-emerald-200" : "bg-red-50 text-red-700"}`}>
            {msg.text} {msg.href && <Link href={msg.href} className="underline">See it</Link>}
          </p>
        )}

        <div className="grid grid-cols-12 gap-5">
          {/* 1 · moment and music */}
          <aside className="col-span-12 lg:col-span-3 space-y-3">
            <section className={`${card} p-4`} data-testid="templates">
              <h2 className="text-xs font-bold uppercase text-gray-500">1 · What&apos;s the moment?</h2>
              <ul className="mt-2 space-y-1.5 text-sm">
                {TEMPLATES.map((t) => {
                  const I = ICON[t.id];
                  return (
                    <li key={t.id}>
                      <button type="button" onClick={() => { setTemplate(t.id); setPick(null); setCaps(null); }} aria-pressed={template === t.id} className={`w-full text-left rounded-lg p-2 flex gap-2 items-center ${template === t.id ? "bg-emerald-50 dark:bg-emerald-900/20 border-2 border-emerald-500" : "border border-gray-200 dark:border-zinc-700 hover:border-emerald-400"}`}>
                        <I className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
                        <span><b className="text-gray-900 dark:text-white">{t.label}</b><span className="block text-xs text-gray-500">{t.hint}</span></span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
            <section className={`${card} p-4 text-sm`} data-testid="sources">
              <h2 className="text-xs font-bold uppercase text-gray-500">{template === "drop" ? "Your item" : template === "milestone" ? "Your milestone" : template === "stems" ? "The part" : "The music"}</h2>
              {!src ? (
                <div className="h-20 animate-pulse" />
              ) : options.length === 0 ? (
                <p className="mt-2 text-xs text-gray-500">
                  {template === "drop" ? <>Nothing on sale yet. <Link href="/marketplace" className="underline">Sell merch or a beat</Link>.</> : template === "milestone" ? "No new milestones yet. Your first sale and 100 followers will show here." : template === "finished" ? <>Tracks show here once everyone has signed the split. <Link href="/compose" className="underline">Compose Room</Link></> : <>No tracks yet. <Link href="/compose" className="underline">Start one in the Compose Room</Link>.</>}
                </p>
              ) : (
                <ul className="mt-2 space-y-1 max-h-72 overflow-y-auto">
                  {options.map((o) => (
                    <li key={`${o.pick.kind}:${o.pick.id}`}>
                      <button type="button" onClick={() => choose(o.pick)} aria-pressed={pick?.id === o.pick.id} className={`w-full text-left rounded-lg px-2 py-1.5 ${pick?.id === o.pick.id ? "bg-emerald-50 dark:bg-emerald-900/20 ring-1 ring-emerald-500" : "hover:bg-gray-50 dark:hover:bg-zinc-800"}`}>
                        <b className="block truncate text-gray-900 dark:text-white">{o.label}</b>
                        <span className="block text-xs text-gray-500 truncate">{o.sub}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {template === "collab" && (
                <label className="mt-3 block text-xs font-semibold text-gray-700 dark:text-gray-300">Looking for
                  <input value={looking} onChange={(e) => setLooking(e.target.value.slice(0, 60))} onBlur={() => pick && fetchCaptions()} className="mt-1 w-full rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-2 py-1.5 text-sm" placeholder="a vocalist" />
                </label>
              )}
            </section>
            <Socials key={src ? "loaded" : "loading"} initial={src?.socials ?? null} />
          </aside>

          {/* 2 · clip and previews */}
          <main className="col-span-12 lg:col-span-5 space-y-3">
            <section className={`${card} p-4`} data-testid="clip">
              <h2 className="text-xs font-bold uppercase text-gray-500">2 · {hasAudio ? `The ${len} seconds that sound best` : "The music"}</h2>
              {!pick ? (
                <p className="mt-2 text-sm text-gray-500">Pick {template === "drop" ? "an item" : template === "milestone" ? "a milestone" : "a track"} on the left.</p>
              ) : audio.status === "loading" ? (
                <p className="mt-2 text-sm text-gray-500 flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />Loading the audio…</p>
              ) : audio.status === "blocked" ? (
                <Teasers song={song} note={audio.note} meId={null} onChanged={() => setPick((p) => (p ? { ...p } : p))} />
              ) : audio.status === "ready" && audio.levels && audio.buf ? (
                <>
                  <div className="mt-2 rounded-lg bg-gray-50 dark:bg-zinc-800 p-3 cursor-pointer select-none" onClick={seek} role="slider" aria-label="Where the clip starts" aria-valuemin={0} aria-valuemax={Math.round(audio.buf.duration)} aria-valuenow={Math.round(start)} tabIndex={0}
                    onKeyDown={(e) => { if (e.key === "ArrowRight") setStart((s) => Math.min(audio.buf!.duration - len, s + 1)); if (e.key === "ArrowLeft") setStart((s) => Math.max(0, s - 1)); }}>
                    <div className="flex items-center gap-[1px] h-16" data-testid="waveform">
                      {audio.levels.filter((_, i) => i % Math.max(1, Math.floor(audio.levels!.length / BARS)) === 0).slice(0, BARS).map((v, i, arr) => {
                        const at = (i / arr.length) * audio.buf!.duration;
                        const on = at >= start && at < start + len;
                        return <span key={i} className={`flex-1 rounded-full ${on ? "bg-emerald-600" : "bg-gray-300 dark:bg-zinc-600"}`} style={{ height: `${Math.max(6, v * 100)}%` }} />;
                      })}
                    </div>
                    <div className="flex justify-between text-xs text-gray-500 mt-1"><span>0:00</span><span className="font-bold text-emerald-700">{fmtT(start)} – {fmtT(start + len)} · {len}s</span><span>{fmtT(audio.buf.duration)}</span></div>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2 text-xs">
                    <button type="button" onClick={play} className="rounded-full bg-emerald-600 text-white font-bold px-3 py-1.5 inline-flex items-center gap-1" data-testid="play">{playing ? <Pause className="w-3.5 h-3.5" aria-hidden="true" /> : <Play className="w-3.5 h-3.5" aria-hidden="true" />}{playing ? "Stop" : "Play clip"}</button>
                    {CLIP_LENGTHS.map((n) => <button key={n} type="button" onClick={() => setLength(n)} aria-pressed={len === n} className={`${pill} ${len === n ? "border-2 border-emerald-500" : ""}`}>{n}s</button>)}
                    <button type="button" className={`${pill} inline-flex items-center gap-1`} onClick={() => { const lv = audio.levels!; setStart(Math.min(bestWindow(lv, audio.buf!.duration / lv.length, len), Math.max(0, audio.buf!.duration - len))); setVideo(null); }}><Sparkles className="w-3.5 h-3.5" aria-hidden="true" />Best part</button>
                  </div>
                  <p className="mt-1 text-[11px] text-gray-500">Tap the waveform to move the clip.</p>
                </>
              ) : (
                <p className="mt-2 text-sm text-gray-600 dark:text-gray-400">{audio.note ?? "This one is shared as a card."}</p>
              )}
            </section>

            {pick && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <p className="text-xs font-bold text-gray-500 mb-1 flex items-center gap-1"><Video className="w-3.5 h-3.5" aria-hidden="true" />9:16 · Reels, TikTok, Stories</p>
                  {video ? (
                    <video src={video.url} controls playsInline className="w-full aspect-[9/16] rounded-xl bg-black" data-testid="video" />
                  ) : (
                    <canvas ref={tallRef} width={360} height={640} className="w-full rounded-xl bg-black" aria-label="Preview of the 9:16 card" />
                  )}
                </div>
                <div className="space-y-3">
                  <div>
                    <p className="text-xs font-bold text-gray-500 mb-1 flex items-center gap-1"><ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />Square · feed, X</p>
                    <canvas ref={squareRef} width={360} height={360} className="w-full rounded-xl bg-black" aria-label="Preview of the square card" />
                  </div>
                  {hasAudio && (
                    <div className={`${card} p-3 text-xs space-y-2`}>
                      {making >= 0 ? (
                        <p className="font-semibold text-gray-700 dark:text-gray-300" role="status">Making your video… {Math.round(making * 100)}%<span className="block h-1.5 mt-1 rounded bg-gray-100 overflow-hidden"><span className="block h-full bg-emerald-600" style={{ width: `${making * 100}%` }} /></span></p>
                      ) : video ? (
                        <p className="font-semibold text-emerald-700"><Check className="inline w-3.5 h-3.5" aria-hidden="true" /> Video ready ({video.file.name.split(".").pop()?.toUpperCase()})</p>
                      ) : (
                        <button type="button" onClick={() => void ensureVideo()} className="w-full rounded-full bg-zinc-900 text-white font-bold py-2" data-testid="make-video" disabled={!fmt}>{fmt ? `Make the video (${len}s)` : "This browser can't make videos"}</button>
                      )}
                      <button type="button" onClick={() => audio.buf && download(clipWav(audio.buf, start, len), `${name}-clip.wav`)} className="text-gray-600 dark:text-gray-400 font-semibold inline-flex items-center gap-1"><Download className="w-3.5 h-3.5" aria-hidden="true" />Audio clip (WAV)</button>
                      <button type="button" onClick={async () => { const f = await cardFile(true); if (f) download(f, f.name); }} className="block text-gray-600 dark:text-gray-400 font-semibold inline-flex items-center gap-1"><Download className="w-3.5 h-3.5" aria-hidden="true" />Square card (PNG)</button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </main>

          {/* 3 · captions, 4 · post and share */}
          <aside className="col-span-12 lg:col-span-4 space-y-3">
            <section className={`${card} p-4`} data-testid="captions">
              <h2 className="text-xs font-bold uppercase text-gray-500">3 · Captions</h2>
              <div className="mt-2 flex gap-1 text-xs font-bold" role="tablist">
                {PLACES.map((p) => <button key={p.id} type="button" role="tab" aria-selected={place === p.id} onClick={() => setPlace(p.id)} className={`rounded-full px-3 py-1 ${place === p.id ? "bg-zinc-900 text-white" : "bg-gray-100 dark:bg-zinc-800"}`}>{p.label}</button>)}
              </div>
              {!pick ? (
                <p className="mt-2 text-sm text-gray-500">Captions appear when you pick the music.</p>
              ) : !caps ? (
                <div className="mt-2 h-28 rounded-lg bg-gray-100 dark:bg-zinc-800 animate-pulse" />
              ) : (
                <>
                  <textarea value={caps[place]} onChange={(e) => setCaps({ ...caps, [place]: e.target.value.slice(0, PLACES.find((p) => p.id === place)!.max) })} rows={6} aria-label={`Caption for ${place}`} className="mt-2 w-full rounded-lg border border-gray-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 p-3 text-sm" />
                  <p className="text-[11px] text-gray-500 text-right">{caps[place].length}/{PLACES.find((p) => p.id === place)!.max}</p>
                  <div className="flex flex-wrap gap-2 text-xs">
                    <button type="button" disabled={capBusy} onClick={() => fetchCaptions("another")} className={`${pill} inline-flex items-center gap-1`}><Sparkles className="w-3.5 h-3.5" aria-hidden="true" />Another version</button>
                    <button type="button" disabled={capBusy} onClick={() => fetchCaptions("shorter")} className={pill}>Shorter</button>
                    <button type="button" disabled={capBusy} onClick={() => fetchCaptions("hype")} className={pill}>More hype</button>
                    <button type="button" onClick={() => copy(caps[place], `cap-${place}`)} className={`${pill} inline-flex items-center gap-1`}><Copy className="w-3.5 h-3.5" aria-hidden="true" />{copied === `cap-${place}` ? "Copied" : "Copy"}</button>
                  </div>
                  {aiNote && <p className="mt-2 text-xs text-amber-700">{aiNote}</p>}
                  <p className="mt-2 text-xs text-gray-500 flex gap-1"><AtSign className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />Collaborators are tagged only if they&apos;ve allowed it; otherwise they&apos;re named.</p>
                  {src?.me.gridLink && <p className="mt-1 text-xs text-gray-500">“Link in bio”: your GRID Link is <button type="button" onClick={() => copy(src.me.gridLink!, "link")} className="underline">{copied === "link" ? "copied" : src.me.gridLink.replace(/^https?:\/\//, "")}</button></p>}
                </>
              )}
            </section>

            <section className={`${card} p-4 space-y-2`} data-testid="share">
              <h2 className="text-xs font-bold uppercase text-gray-500">4 · Post and share</h2>
              <button type="button" disabled={!caps || !!busy || making >= 0} onClick={postOnGrid} className="w-full rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2.5 flex items-center justify-center gap-2 text-sm disabled:opacity-50" data-testid="post-grid">
                {busy === "grid" ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <Send className="w-4 h-4" aria-hidden="true" />}Post on GRID
              </button>
              {canShareFiles && (
                <button type="button" disabled={!caps || !!busy || making >= 0} onClick={shareToApps} className="w-full rounded-full bg-zinc-900 text-white font-bold py-2.5 flex items-center justify-center gap-2 text-sm disabled:opacity-50" data-testid="share-apps">
                  <Share2 className="w-4 h-4" aria-hidden="true" />Share to Instagram, TikTok…
                </button>
              )}
              <div className="grid grid-cols-3 gap-2 text-xs" data-testid="kit">
                {(["instagram", "tiktok", "x"] as const).map((p) => (
                  <button key={p} type="button" disabled={!caps || !!busy || making >= 0} onClick={() => kit(p)} className="rounded-xl border border-gray-200 dark:border-zinc-700 p-2 text-left hover:border-emerald-500 disabled:opacity-50">
                    <b className="block text-gray-900 dark:text-white">{p === "x" ? "X" : p === "tiktok" ? "TikTok" : "Instagram"}</b>
                    <span className="text-emerald-700 dark:text-emerald-400 font-semibold">{p === "x" ? "Open X with the caption" : `Download ${hasAudio ? "video" : "card"} + copy caption`}</span>
                  </button>
                ))}
              </div>
              <button type="button" disabled={!caps || !!busy} onClick={async () => { if (await saveDraft()) setMsg({ ok: true, text: "Draft saved." }); }} className="w-full text-xs font-bold text-gray-600 dark:text-gray-400 py-1">Save draft</button>
              <p className="text-[11px] text-gray-500 flex gap-1"><ShieldCheck className="w-3.5 h-3.5 shrink-0 text-emerald-600" aria-hidden="true" />You publish it yourself in each app. GRID never posts for you or connects to your accounts. Up to 10 a day.</p>
            </section>

            {drafts.length > 0 && (
              <section className={`${card} p-4 text-sm`} data-testid="recent">
                <h2 className="font-bold text-gray-900 dark:text-white">Recent</h2>
                <ul className="mt-2 space-y-1.5 text-xs text-gray-600 dark:text-gray-400">
                  {drafts.slice(0, 6).map((d) => (
                    <li key={d.id}>
                      {d.shared_to.length ? "✓" : "•"} {TEMPLATES.find((t) => t.id === d.template)?.label} · {d.shared_to.length ? d.shared_to.map((s) => SHARE_LABEL[s] ?? s).join(", ") : "draft"} · {new Date(d.updated_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
                      {d.post_id && <Link href={`/post/${d.post_id}`} className="ml-1 underline">post</Link>}
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </aside>
        </div>
        <p className="mt-6 text-xs text-gray-500">{tpl.label}: {tpl.hint.toLowerCase()}. Videos are made on your device and are not stored until you post them.</p>
      </div>
    </div>
  );
}

/** Teasers of co-written music: every writer on the signed split decides. */
function Teasers({ song, note, onChanged }: { song: Song | null; note?: string; meId: string | null; onChanged: () => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  if (!song) return <p className="mt-2 text-sm text-gray-600">{note}</p>;
  async function allow() {
    setBusy(true);
    const r = await fetch(`/api/writers/${song!.id}/teasers`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ allow: true }) }).catch(() => null);
    setBusy(false);
    if (r?.ok) onChanged();
    else setErr((await r?.json().catch(() => ({})))?.error || "Couldn't save.");
  }
  return (
    <div className="mt-2 rounded-lg bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-900 p-3 text-sm text-amber-900 dark:text-amber-200" data-testid="teasers-blocked">
      <p className="font-semibold flex items-center gap-1.5"><ShieldCheck className="w-4 h-4" aria-hidden="true" />{note}</p>
      {song.signed && song.teasers.waiting.length > 0 && <p className="text-xs mt-1">Waiting for: {song.teasers.waiting.join(", ")}. Until then, share the card without audio.</p>}
      <div className="mt-2 flex flex-wrap gap-2">
        {song.signed && <button type="button" disabled={busy} onClick={allow} className="rounded-full bg-emerald-600 text-white text-xs font-bold px-3 py-1.5">Allow teasers from me</button>}
        <Link href={`/compose/${song.id}`} className="rounded-full border border-amber-400 text-xs font-bold px-3 py-1.5">Open the room</Link>
      </div>
      {err && <p className="text-xs text-red-600 mt-1">{err}</p>}
    </div>
  );
}

function Socials({ initial }: { initial: Sources["socials"] | null }) {
  const [open, setOpen] = useState(false);
  const [v, setV] = useState(() => ({ instagram: initial?.instagram ?? "", tiktok: initial?.tiktok ?? "", x: initial?.x ?? "", allowTagging: !!initial?.allow_tagging }));
  const [note, setNote] = useState("");
  async function save() {
    const r = await fetch("/api/create/socials", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(v) }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    setNote(r?.ok ? "Saved." : d.error || "Couldn't save.");
  }
  return (
    <section className={`${card} p-4 text-sm`} data-testid="socials">
      <button type="button" onClick={() => setOpen((o) => !o)} className="w-full text-left font-bold text-gray-900 dark:text-white flex items-center gap-1.5"><AtSign className="w-4 h-4 text-emerald-600" aria-hidden="true" />Your handles and tagging</button>
      {open && (
        <div className="mt-2 space-y-2">
          {(["instagram", "tiktok", "x"] as const).map((k) => (
            <label key={k} className="block text-xs font-semibold text-gray-700 dark:text-gray-300">{k === "x" ? "X" : k === "tiktok" ? "TikTok" : "Instagram"}
              <input value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value.replace(/^@/, "") })} className="mt-1 w-full rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-2 py-1.5 text-sm" placeholder="handle, without @" />
            </label>
          ))}
          <label className="flex items-start gap-2 text-xs text-gray-700 dark:text-gray-300"><input type="checkbox" checked={v.allowTagging} onChange={(e) => setV({ ...v, allowTagging: e.target.checked })} className="mt-0.5" />Let collaborators tag me in what they share</label>
          <button type="button" onClick={save} className="rounded-full bg-emerald-600 text-white text-xs font-bold px-3 py-1.5">Save</button>
          {note && <span className="ml-2 text-xs text-gray-600">{note}</span>}
        </div>
      )}
    </section>
  );
}
