"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Link2, Upload } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { EVIDENCE_KINDS, type AssetKind } from "@/lib/rights/core";

const input = "w-full rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-950 px-3 py-2 text-sm";

/** Add evidence (private upload or a link). */
export function EvidenceAdder({ kind, id }: { kind: AssetKind; id: string }) {
  const router = useRouter();
  const [ek, setEk] = useState<string>("split_sheet");
  const [desc, setDesc] = useState("");
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const add = async (extra: { url?: string; file_path?: string }) => {
    const res = await fetch(`/api/rights/${kind}/${id}/evidence`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind: ek, description: desc, ...extra }) }).catch(() => null);
    const d = await res?.json().catch(() => ({}));
    if (!res?.ok) throw new Error(d?.error || "Couldn't add it.");
    setDesc(""); setUrl(""); setMsg("Added."); router.refresh();
  };
  const upload = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true); setMsg("");
    try {
      const r = await fetch(`/api/rights/${kind}/${id}/upload-url`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ contentType: file.type, size: file.size }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "Upload failed.");
      const { error } = await createClient().storage.from(d.bucket).uploadToSignedUrl(d.path, d.token, file, { contentType: file.type });
      if (error) throw new Error("Upload failed. Try again.");
      await add({ file_path: d.path });
    } catch (e) { setMsg(e instanceof Error ? e.message : "Upload failed."); }
    setBusy(false);
  };
  return (
    <div className="mt-3 rounded-xl bg-gray-50 dark:bg-gray-950 p-3 space-y-2">
      <div className="grid sm:grid-cols-2 gap-2">
        <label className="text-xs font-medium">What is it?<select value={ek} onChange={(e) => setEk(e.target.value)} className={`mt-1 ${input}`}>{EVIDENCE_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}</select></label>
        <label className="text-xs font-medium">Short description<input maxLength={300} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="e.g. Split sheet signed by all 3 writers" className={`mt-1 ${input}`} /></label>
      </div>
      <div className="flex flex-wrap gap-2 items-end">
        <label className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-bold bg-emerald-600 text-white cursor-pointer hover:bg-emerald-700 ${busy ? "opacity-60 pointer-events-none" : ""}`}><Upload className="w-4 h-4" aria-hidden="true" />{busy ? "Uploading…" : "Upload a file"}<input type="file" accept="application/pdf,image/jpeg,image/png,text/plain,application/zip" className="sr-only" onChange={(e) => upload(e.target.files?.[0])} /></label>
        <span className="text-xs text-gray-500 pb-2">or</span>
        <label className="flex-1 min-w-[200px] text-xs font-medium"><span className="sr-only">Link</span><input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https:// link (PRS registration, Drive…)" className={input} /></label>
        <button type="button" disabled={!url || busy} onClick={() => { setBusy(true); setMsg(""); add({ url }).catch((e) => setMsg(e.message)).finally(() => setBusy(false)); }} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-bold border border-emerald-600 text-emerald-700 dark:text-emerald-400 disabled:opacity-40"><Link2 className="w-4 h-4" aria-hidden="true" />Add link</button>
      </div>
      <p className="text-[11px] text-gray-500">Files are private: only you, the people listed and GRID&apos;s team can open them. PDF, JPG, PNG, TXT or ZIP up to 25 MB.</p>
      {msg && <p role="status" className="text-sm text-gray-700 dark:text-gray-300">{msg}</p>}
    </div>
  );
}

/** "Send to GRID to verify". */
export function SubmitButton({ kind, id, blockers }: { kind: AssetKind; id: string; blockers: string[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const go = async () => {
    setBusy(true); setError("");
    const res = await fetch(`/api/rights/${kind}/${id}/submit`, { method: "POST" }).catch(() => null);
    setBusy(false);
    if (!res?.ok) return setError((await res?.json().catch(() => ({})))?.error || "Couldn't submit.");
    router.refresh();
  };
  return (
    <div>
      <button type="button" onClick={go} disabled={busy || blockers.length > 0} className="px-5 py-2.5 rounded-lg text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-40">{busy ? "Sending…" : "Send to GRID to verify"}</button>
      {blockers.length > 0 && <ul className="mt-2 text-xs text-gray-600 dark:text-gray-400 list-disc pl-5">{blockers.map((b) => <li key={b}>{b}</li>)}</ul>}
      {error && <p role="alert" className="mt-2 text-sm text-red-600">{error}</p>}
    </div>
  );
}
