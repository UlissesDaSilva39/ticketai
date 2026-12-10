"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Clapperboard, Loader2, Rocket, ShoppingBag, Upload } from "lucide-react";
import PromoteButton from "@/components/promote/PromoteButton";
import { getVideoDuration, MAX_VIDEO_MB, uploadMedia } from "@/components/grid/media";
import { gbp, type ShopItem } from "@/lib/posts/shop";
import { checkReel, MAX_REEL_SECONDS } from "@/lib/reels/core";

const GROUPS: [string, string][] = [["listing", "Beats & packs"], ["merch", "Merch"], ["gear", "Gear"], ["service", "Services"], ["licence", "Licences"], ["event", "Tickets"]];
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;

export default function CreateReel() {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [seconds, setSeconds] = useState<number | null>(null);
  const [caption, setCaption] = useState("");
  const [items, setItems] = useState<Record<string, ShopItem[]> | null>(null);
  const [tagged, setTagged] = useState<ShopItem | null>(null);
  const [busy, setBusy] = useState<"" | "upload" | "post">("");
  const [err, setErr] = useState<string | null>(null);
  const [posted, setPosted] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetch("/api/posts/sellable", { credentials: "include" }).then((r) => r.json()).then((d) => setItems(d.items ?? {})).catch(() => setItems({}));
  }, []);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  async function pick(f: File | undefined) {
    setErr(null);
    if (!f) return;
    if (!f.type.startsWith("video/")) return setErr("Please choose a video (MP4, MOV or WebM).");
    if (f.size / 1024 / 1024 > MAX_VIDEO_MB) return setErr(`Videos must be under ${MAX_VIDEO_MB} MB.`);
    const d = await getVideoDuration(f).catch(() => null);
    if (d === null) return setErr("This video format can't be read by your browser. Try an MP4.");
    const problem = checkReel({ seconds: d, caption: "" });
    if (problem) return setErr(problem);
    setFile(f);
    setSeconds(d);
    setPreview(URL.createObjectURL(f));
  }

  async function post() {
    if (!file) return setErr("Choose a video first.");
    const problem = checkReel({ seconds, caption });
    if (problem) return setErr(problem);
    setErr(null);
    setBusy("upload");
    let url: string;
    try {
      url = (await uploadMedia(file)).url;
    } catch (e) {
      setBusy("");
      return setErr(e instanceof Error ? e.message : "Upload failed. Please try again.");
    }
    setBusy("post");
    const r = await fetch("/api/posts/create", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ body: caption.trim(), video_url: url, ...(tagged ? { post_type: "sell", item_kind: tagged.kind, item_id: tagged.id } : {}) }),
    }).catch(() => null);
    const d = await r?.json().catch(() => null);
    setBusy("");
    if (!r?.ok || !d?.post?.id) return setErr(d?.error || "Couldn't post your reel. Please try again.");
    setPosted(d.post.id as string);
  }

  const all = items ? GROUPS.flatMap(([k, label]) => (items[k] ?? []).map((i) => ({ i, group: label }))) : [];
  const card = "bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 shadow-sm";

  if (posted) {
    return (
      <div className="bg-[#f4f2ee] dark:bg-zinc-950 min-h-[calc(100vh-56px)] px-4 py-8">
        <div className={`${card} mx-auto max-w-lg p-6 text-center`}>
          <CheckCircle2 className="w-12 h-12 mx-auto text-emerald-600" aria-hidden="true" />
          <h1 className="mt-3 text-xl font-bold text-gray-900 dark:text-white">Your reel is live</h1>
          <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">It&apos;s in Reels and on your followers&apos; feed{tagged ? `, with a Buy button for ${tagged.title}` : ""}.</p>
          <div className="mt-5 rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-900/20 p-4 text-left text-sm text-amber-900 dark:text-amber-200">
            <p className="font-bold flex items-center gap-1.5"><Rocket className="w-4 h-4" aria-hidden="true" />Boost this reel</p>
            <p className="mt-1 text-xs">Show it at the top of For you, with a Promoted label. From £2.99 for 24 hours.</p>
            <div className="mt-3"><PromoteButton kind="post" refId={posted} label="Boost this reel" /></div>
          </div>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Link href={`/reels?r=${posted}`} className="rounded-full bg-emerald-600 text-white font-bold px-5 py-2.5 text-sm">Watch it</Link>
            <button type="button" onClick={() => { setPosted(null); setFile(null); setPreview(null); setSeconds(null); setCaption(""); setTagged(null); }} className="rounded-full border border-gray-300 dark:border-zinc-700 font-bold px-5 py-2.5 text-sm text-gray-800 dark:text-gray-200">Post another</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-[#f4f2ee] dark:bg-zinc-950 min-h-[calc(100vh-56px)] px-4 py-6">
      <div className={`${card} mx-auto w-full max-w-3xl p-5`}>
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-xl font-bold text-gray-900 dark:text-white flex items-center gap-2"><Clapperboard className="w-6 h-6 text-emerald-600" aria-hidden="true" />Create a reel</h1>
          <Link href="/reels" className="text-sm font-bold text-emerald-700 dark:text-emerald-400">Watch reels</Link>
        </div>
        <div className="mt-4 grid sm:grid-cols-[220px_1fr] gap-5">
          <div className="relative h-[390px] rounded-2xl overflow-hidden bg-black">
            {preview ? (
              <>
                <video src={preview} controls playsInline className="absolute inset-0 h-full w-full object-cover" data-testid="reel-preview" />
                {seconds !== null && <span className="absolute top-2 left-2 rounded bg-black/60 text-white text-[11px] px-1.5 py-0.5">{mmss(seconds)}</span>}
              </>
            ) : (
              <button type="button" onClick={() => input.current?.click()} className="absolute inset-0 grid place-items-center text-white/80 text-sm">
                <span className="text-center"><Upload className="w-8 h-8 mx-auto mb-2" aria-hidden="true" />Choose a video</span>
              </button>
            )}
          </div>
          <div className="space-y-4">
            <label className="w-full rounded-xl border-2 border-dashed border-gray-300 dark:border-zinc-700 p-3 text-sm text-gray-600 dark:text-gray-300 flex items-center gap-2 cursor-pointer">
              <Upload className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
              <span className="min-w-0 truncate">Vertical video, up to {MAX_REEL_SECONDS} seconds{file ? <> · <b>{file.name}</b></> : " · MP4, MOV or WebM"}</span>
              <input ref={input} type="file" accept="video/mp4,video/quicktime,video/webm" className="sr-only" data-testid="reel-file" onChange={(e) => pick(e.target.files?.[0])} />
            </label>
            <label className="block text-sm font-bold text-gray-900 dark:text-white">Caption
              <textarea value={caption} onChange={(e) => setCaption(e.target.value)} maxLength={2000} rows={3} placeholder="Made this beat in 20 minutes 🔥 Full version in my shop"
                className="mt-1 block w-full rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 font-normal text-sm text-gray-900 dark:text-white" />
            </label>
            <div>
              <p className="text-sm font-bold text-gray-900 dark:text-white flex items-center gap-1"><ShoppingBag className="w-4 h-4 text-emerald-600" aria-hidden="true" />Tag something you sell (optional)</p>
              {items === null ? <p className="mt-2 text-xs text-gray-500">Loading your items…</p> : all.length ? (
                <div className="mt-2 space-y-2 max-h-64 overflow-y-auto" role="radiogroup" aria-label="Item in this reel">
                  {[{ i: null as ShopItem | null, group: "" }, ...all].map(({ i, group }) => {
                    const on = (tagged?.id ?? null) === (i?.id ?? null);
                    const price = i ? (i.free ? "Free" : i.pricePence !== null ? `${i.priceFrom ? "from " : ""}${gbp(i.pricePence)}` : "") : "";
                    return (
                      <button key={i?.id ?? "none"} type="button" role="radio" aria-checked={on} onClick={() => setTagged(i)}
                        className={`w-full flex items-center gap-3 rounded-lg border p-2.5 text-sm text-left ${on ? "border-2 border-emerald-600 bg-emerald-50 dark:bg-emerald-900/20" : "border-gray-200 dark:border-zinc-700"}`}>
                        <span className={`h-4 w-4 shrink-0 rounded-full ${on ? "border-4 border-emerald-600" : "border-2 border-gray-300"}`} />
                        <span className="flex-1 min-w-0">
                          <b className="block truncate text-gray-900 dark:text-white">{i ? i.title : "Nothing to sell in this one"}</b>
                          {i && <span className="text-xs text-gray-500">{[group, price].filter(Boolean).join(" · ")}</span>}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="mt-2 text-xs text-gray-500">Nothing on sale yet. <Link href="/seller" className="font-bold text-emerald-700 dark:text-emerald-400">List a beat, merch or a service</Link> and tag it in your next reel.</p>
              )}
              <p className="mt-1 text-xs text-gray-500">Viewers see a Buy button on the video and pay with GRID&apos;s secure checkout. You keep what you&apos;d keep on any GRID sale.</p>
            </div>
            <div className="rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-900/20 p-3 text-sm text-amber-900 dark:text-amber-200 flex items-start gap-2">
              <Rocket className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
              <span><b>Boost this reel</b> to the top of For you for 24 hours · £2.99 <span className="block text-xs">Optional, after posting. Shows a Promoted label.</span></span>
            </div>
            {err && <p role="alert" className="text-sm text-red-600">{err}</p>}
            <button type="button" onClick={post} disabled={!!busy || !file} className="rounded-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold px-5 py-2.5 inline-flex items-center gap-2">
              {busy && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}{busy === "upload" ? "Uploading…" : busy === "post" ? "Posting…" : "Post reel"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
