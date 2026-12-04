"use client";

import { useEffect, useState } from "react";
import { initials } from "@/lib/display";

type Face = { id: string; name: string; avatar: string | null };
type Data = { following: Face[]; followers: Face[]; newFollowers: number };

// One request shared by every FollowFaces on the page.
let pending: Promise<Data | null> | null = null;
function load(): Promise<Data | null> {
  if (!pending) {
    pending = fetch("/api/me/follow-faces", { credentials: "same-origin" })
      .then((r) => (r.ok ? (r.json() as Promise<Data>) : null))
      .catch(() => null);
    setTimeout(() => { pending = null; }, 60_000);
  }
  return pending;
}

/** Overlapping profile photos under "Following" / "Followers" (same look as the GRID LIVE row). */
export default function FollowFaces({ kind }: { kind: "following" | "followers" }) {
  const [data, setData] = useState<Data | null>(null);
  useEffect(() => {
    let alive = true;
    load().then((d) => { if (alive) setData(d); });
    return () => { alive = false; };
  }, []);

  const faces = data?.[kind] ?? [];
  const fresh = kind === "followers" ? data?.newFollowers ?? 0 : 0;
  if (!faces.length && !fresh) return null;

  return (
    <span className="mt-1.5 flex items-center justify-center gap-1.5" data-testid={`follow-faces-${kind}`}>
      {faces.length > 0 && (
        <span className="flex -space-x-2" aria-hidden="true">
          {faces.map((f) => <Face key={f.id} face={f} />)}
        </span>
      )}
      {fresh > 0 && (
        <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-900/30 rounded-full px-1.5 py-0.5">
          +{fresh > 99 ? "99" : fresh} new
        </span>
      )}
    </span>
  );
}

const RING = "w-6 h-6 rounded-full ring-2 ring-white dark:ring-zinc-900";

function Face({ face }: { face: Face }) {
  const [broken, setBroken] = useState(false);
  if (face.avatar && !broken) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={face.avatar} alt="" title={face.name} onError={() => setBroken(true)} className={`${RING} object-cover bg-gray-100`} />;
  }
  return <span title={face.name} className={`${RING} grid place-items-center bg-emerald-700 text-white font-bold text-[9px]`}>{initials(face.name)}</span>;
}
