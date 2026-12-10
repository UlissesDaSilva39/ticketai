"use client";

// GRID Messages: Congratulations cards, the Celebrate window, the inbox strip and the in-chat banner.
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Cake, FileSignature, Gift, Mic2, Music2, PartyPopper, Play, Sparkles, X } from "lucide-react";
import { STYLES, TIP_CHOICES, actionLabel, composeMessage, heading, targetHref, type Kind, type Moment, type Parsed, type Style } from "@/lib/messages/celebrate";
import { initials } from "@/lib/display";
import { COIN_PACKS } from "@/lib/live/catalog";

type Msg = { id: string; conversation_id: string; sender_id: string; body: string; read_at: string | null; created_at: string };
const KIND_ICON: Record<Kind, { Icon: typeof Music2; bg: string }> = {
  track: { Icon: Music2, bg: "bg-emerald-600" }, gig: { Icon: Mic2, bg: "bg-amber-500" }, licence: { Icon: FileSignature, bg: "bg-sky-600" },
  birthday: { Icon: Cake, bg: "bg-pink-500" }, general: { Icon: Sparkles, bg: "bg-fuchsia-600" },
};
const gbp = (p: number) => `£${(p / 100).toFixed(p % 100 ? 2 : 0)}`;

function Face({ name, src, size = "h-11 w-11" }: { name: string; src: string | null; size?: string }) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" className={`${size} rounded-full object-cover`} />
  ) : <span className={`${size} grid place-items-center rounded-full bg-emerald-700 text-xs font-bold text-white`}>{initials(name)}</span>;
}

/** A celebration message, drawn as a card instead of a text bubble. */
export function CelebrateCard({ c, mine, otherUsername }: { c: Parsed; mine: boolean; otherUsername?: string | null }) {
  const s = STYLES.find((x) => x.id === c.style) ?? STYLES[0];
  const K = KIND_ICON[c.kind];
  const href = mine ? targetHref(c.kind, c.refId, otherUsername) : c.kind === "birthday" || c.kind === "general" ? "/profile" : targetHref(c.kind, c.refId);
  return (
    <div className={`w-72 max-w-full rounded-2xl ${mine ? "rounded-br-sm" : "rounded-bl-sm"} overflow-hidden border border-gray-200 dark:border-zinc-700 shadow-sm text-left`} data-testid="celebrate-card">
      <div className={`relative bg-gradient-to-br ${s.grad} px-4 pt-4 pb-3 text-white`}>
        <span className="absolute right-3 top-2 text-2xl" aria-hidden="true">{s.emoji}</span>
        <p className="text-[10px] font-bold uppercase tracking-widest text-white/80">{c.kind === "birthday" ? "Birthday wishes" : "Congratulations"}</p>
        <p className="mt-1 pr-8 text-base font-bold leading-snug">{c.heading}</p>
        {c.note && <p className="mt-1 text-sm text-white/90 whitespace-pre-line break-words">{c.note}</p>}
      </div>
      <Link href={href} className="bg-white dark:bg-zinc-900 px-3 py-2.5 flex items-center gap-3 hover:bg-gray-50 dark:hover:bg-zinc-800">
        <span className={`w-9 h-9 rounded-lg ${K.bg} grid place-items-center`}>{c.kind === "track" ? <Play className="w-4 h-4 text-white fill-white" aria-hidden="true" /> : <K.Icon className="w-4 h-4 text-white" aria-hidden="true" />}</span>
        <span className="flex-1 min-w-0 text-sm font-semibold text-gray-900 dark:text-white">{actionLabel(c.kind)}</span>
        <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400">Open</span>
      </Link>
      {c.tip && <div className="bg-amber-50 dark:bg-amber-900/20 border-t border-amber-100 dark:border-amber-900 px-3 py-2 text-xs text-amber-900 dark:text-amber-200 flex items-center gap-1.5"><Gift className="w-3.5 h-3.5" aria-hidden="true" />{c.tip}</div>}
    </div>
  );
}

/** Pick a card, add a note and (optionally) a tip, then send. Starts the chat if there isn't one yet. */
export function CelebrateDialog({ moment, otherId, otherName, conversationId, onClose, onSent }: {
  moment: Pick<Moment, "kind" | "refId" | "title"> | null; otherId: string; otherName: string; conversationId?: string;
  onClose: () => void; onSent: (m: Msg | null, conversationId: string) => void;
}) {
  const kind: Kind = moment?.kind ?? "general";
  const refId = moment?.refId ?? otherId;
  const [style, setStyle] = useState<Style>(kind === "birthday" ? "birthday" : "congrats");
  const [note, setNote] = useState("");
  const [coins, setCoins] = useState<number>(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<{ text: string; coins?: boolean } | null>(null);
  const first = otherName.split(" ")[0];
  const choices = STYLES.filter((s) => (kind === "birthday" ? true : s.id !== "birthday"));
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === "Escape" && onClose(); window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [onClose]);

  async function buyCoins(need: number) {
    const pack = COIN_PACKS.find((p) => p.coins >= need) ?? COIN_PACKS[COIN_PACKS.length - 1];
    setBusy(true);
    const r = await fetch("/api/coins/checkout", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ packId: pack.id, returnTo: window.location.pathname }) }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    if (r?.ok && d.url) return void window.location.assign(d.url);
    setBusy(false); setErr({ text: d.error || "Couldn't start checkout." });
  }

  async function send() {
    setBusy(true); setErr(null);
    let conv = conversationId;
    if (!conv) {
      const r = await fetch("/api/messages/start", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ otherUserId: otherId }) }).catch(() => null);
      const j = r ? await r.json().catch(() => ({})) : {};
      if (!r?.ok || !j.conversationId) { setBusy(false); return setErr({ text: j.error || "Couldn't open the chat." }); }
      conv = j.conversationId as string;
    }
    if (coins > 0) {
      const target = kind === "track" ? { targetType: "post", targetId: refId } : { targetType: "profile", targetId: otherId };
      const r = await fetch("/api/tips", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...target, coins }) }).catch(() => null);
      const j = r ? await r.json().catch(() => ({})) : {};
      if (!r?.ok) { setBusy(false); return setErr({ text: j.code === "insufficient_coins" ? "You don't have enough coins for that tip." : j.error || "The tip didn't go through.", coins: j.code === "insufficient_coins" }); }
    }
    const body = composeMessage({ origin: window.location.origin, style, kind, refId, title: moment?.title ?? null, note, tipPence: coins });
    const r = await fetch("/api/messages/send", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ conversationId: conv, body }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setBusy(false);
    if (!r?.ok) return setErr({ text: j.error || "Couldn't send. Please try again." });
    onSent((j.message as Msg) ?? null, conv!);
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/40 grid place-items-center p-4" role="dialog" aria-modal="true" aria-label={`Celebrate ${otherName}`} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="w-full max-w-md max-h-[92vh] overflow-y-auto rounded-2xl bg-white dark:bg-zinc-900 shadow-xl" data-testid="celebrate-dialog">
        <div className="flex items-start justify-between p-5 pb-3">
          <div><p className="text-xs font-bold uppercase tracking-wider text-gray-500">Celebrate {first}</p><h2 className="text-lg font-bold text-gray-900 dark:text-white">{heading(kind, style, moment?.title ?? null).replace(/^\p{Extended_Pictographic}️?\s*/u, "")}</h2></div>
          <button type="button" onClick={onClose} aria-label="Close" className="text-gray-400 hover:text-gray-700"><X className="w-5 h-5" /></button>
        </div>
        <div className="px-5 space-y-4">
          <div>
            <p className="text-sm font-bold text-gray-900 dark:text-white">Pick a card</p>
            <div className={`mt-2 grid ${choices.length > 3 ? "grid-cols-4" : "grid-cols-3"} gap-2`} role="radiogroup" aria-label="Card">
              {choices.map((s) => (
                <button key={s.id} type="button" role="radio" aria-checked={style === s.id} onClick={() => setStyle(s.id)} className={`rounded-xl bg-gradient-to-br ${s.grad} text-white p-2.5 h-20 flex flex-col justify-between text-left ${style === s.id ? "ring-2 ring-offset-2 ring-emerald-600 dark:ring-offset-zinc-900" : ""}`} data-testid="celebrate-style">
                  <span className="text-xl" aria-hidden="true">{s.emoji}</span><b className="text-xs">{s.label}</b>
                </button>
              ))}
            </div>
          </div>
          <label className="block text-sm font-bold text-gray-900 dark:text-white">Your message (optional)
            <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} rows={2} placeholder={kind === "birthday" ? "Have the best day!" : kind === "gig" ? "Smash it! 🎤" : "Can't stop playing it."} className="mt-1 w-full rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-3 py-2 text-sm font-normal text-gray-900 dark:text-white" data-testid="celebrate-note" />
          </label>
          <div>
            <p className="text-sm font-bold text-gray-900 dark:text-white flex items-center gap-1"><Gift className="w-4 h-4 text-amber-500" aria-hidden="true" />Add a tip (optional)</p>
            <div className="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-label="Tip">
              {TIP_CHOICES.map((c) => <button key={c} type="button" role="radio" aria-checked={coins === c} onClick={() => setCoins(c)} className={`rounded-full px-3 py-1.5 text-xs font-bold ${coins === c ? "bg-emerald-600 text-white" : "border border-gray-300 dark:border-zinc-700 text-gray-800 dark:text-gray-200"}`} data-testid="celebrate-tip">{c ? gbp(c) : "None"}</button>)}
            </div>
            <p className="mt-1 text-[11px] text-gray-500">Paid with your GRID coins. {first} gets 70% of every tip.</p>
          </div>
          {err && <p role="alert" className="text-sm text-red-600">{err.text}{err.coins && <> <button type="button" onClick={() => buyCoins(coins)} className="font-bold underline" data-testid="celebrate-buy-coins">Get coins</button> or choose None.</>}</p>}
        </div>
        <div className="p-5">
          <button type="button" onClick={send} disabled={busy} className="w-full rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3 inline-flex justify-center items-center gap-1.5 disabled:opacity-60" data-testid="celebrate-send"><PartyPopper className="w-4 h-4" aria-hidden="true" />{busy ? "Sending…" : coins ? `Send card + ${gbp(coins)} tip` : "Send card"}</button>
        </div>
      </div>
    </div>
  );
}

/** "Celebrate your people" at the top of the inbox. */
export function CelebrateStrip() {
  const router = useRouter();
  const [moments, setMoments] = useState<Moment[] | null>(null);
  const [open, setOpen] = useState<Moment | null>(null);
  useEffect(() => {
    let live = true;
    fetch("/api/messages/moments", { cache: "no-store" }).then((r) => (r.ok ? r.json() : { moments: [] })).then((j) => live && setMoments(j.moments ?? [])).catch(() => live && setMoments([]));
    return () => { live = false; };
  }, []);
  if (!moments?.length) return null;
  return (
    <div className="mx-4 mb-3 rounded-xl bg-gradient-to-r from-emerald-50 to-amber-50 dark:from-emerald-950/40 dark:to-amber-950/30 border border-emerald-100 dark:border-emerald-900 p-3" data-testid="celebrate-strip">
      <p className="text-xs font-bold text-gray-900 dark:text-white flex items-center gap-1"><PartyPopper className="w-4 h-4 text-amber-500" aria-hidden="true" />Celebrate your people</p>
      <div className="mt-2 flex gap-3 overflow-x-auto pb-1">
        {moments.map((m) => {
          const K = KIND_ICON[m.kind];
          return (
            <button key={`${m.userId}-${m.refId}`} type="button" onClick={() => setOpen(m)} className="flex flex-col items-center w-16 shrink-0" data-testid="celebrate-person" aria-label={`Celebrate ${m.name}: ${m.label}`}>
              <span className="relative"><Face name={m.name} src={m.avatar} /><span className={`absolute -bottom-1 -right-1 grid h-5 w-5 place-items-center rounded-full ring-2 ring-white dark:ring-zinc-900 ${K.bg}`}><K.Icon className="w-3 h-3 text-white" aria-hidden="true" /></span></span>
              <span className="mt-1 text-[11px] font-semibold text-gray-900 dark:text-white truncate w-full text-center">{m.name.split(" ")[0]}</span>
              <span className="text-[10px] text-gray-500 truncate w-full text-center">{m.label}</span>
            </button>
          );
        })}
      </div>
      {open && <CelebrateDialog moment={open} otherId={open.userId} otherName={open.name} onClose={() => setOpen(null)} onSent={(_m, conv) => { setOpen(null); setMoments((ms) => (ms ?? []).filter((x) => x !== open)); router.push(`/messages/${conv}`); router.refresh(); }} />}
    </div>
  );
}

/** "Maya released Golden Hour yesterday · Congratulate" at the top of a chat. */
export function MomentBanner({ moment, onCelebrate }: { moment: Moment; onCelebrate: () => void }) {
  const K = KIND_ICON[moment.kind];
  const first = moment.name.split(" ")[0];
  const text = moment.kind === "birthday" ? `It's ${first}'s birthday${moment.label.endsWith("tomorrow") ? " tomorrow" : " today"}` : moment.kind === "track" ? `${first} released ${moment.title ? `“${moment.title}”` : "a new track"}` : moment.kind === "gig" ? `${first} has a gig: ${moment.label.replace(/^Gig /, "")}` : `${first} put ${moment.title ? `“${moment.title}”` : "a track"} up for licensing`;
  return (
    <div className="mx-4 mt-3 rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-900/20 px-3 py-2 flex items-center gap-2 text-sm" data-testid="moment-banner">
      <K.Icon className="w-4 h-4 text-amber-600 shrink-0" aria-hidden="true" />
      <span className="flex-1 min-w-0 text-amber-900 dark:text-amber-200 font-semibold">{text}</span>
      <button type="button" onClick={onCelebrate} className="shrink-0 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-3 py-1.5 inline-flex items-center gap-1" data-testid="moment-celebrate"><PartyPopper className="w-3.5 h-3.5" aria-hidden="true" />{moment.kind === "birthday" ? "Say happy birthday" : moment.kind === "gig" ? "Wish luck" : "Congratulate"}</button>
    </div>
  );
}
