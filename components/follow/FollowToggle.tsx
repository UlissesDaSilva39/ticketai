"use client";

// GRID-styled follow / unfollow button for people, artists, promoters and venues.
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, UserPlus } from "lucide-react";

type Props = {
  targetType: "user" | "artist" | "promoter" | "venue";
  targetId: string;
  initialFollowing: boolean;
  /** Where to send signed-out visitors after they log in. */
  loginRedirect?: string;
  signedIn?: boolean;
  size?: "sm" | "md";
};

export default function FollowToggle({ targetType, targetId, initialFollowing, loginRedirect, signedIn = true, size = "sm" }: Props) {
  const router = useRouter();
  const [following, setFollowing] = useState(initialFollowing);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function toggle(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (!signedIn) return router.push(`/login?redirect=${encodeURIComponent(loginRedirect ?? window.location.pathname)}`);
    const next = !following;
    setFollowing(next);
    setBusy(true);
    setError("");
    try {
      const r = await fetch("/api/follows/toggle", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ targetType, targetId, following: next }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || d.error) throw new Error(d.error ?? "Couldn't update. Try again.");
      if (typeof d.following === "boolean") setFollowing(d.following);
    } catch (err) {
      setFollowing(!next);
      setError(err instanceof Error ? err.message : "Couldn't update. Try again.");
    } finally {
      setBusy(false);
    }
  }

  const pad = size === "md" ? "px-5 py-2.5 text-sm" : "px-3.5 py-1.5 text-xs";
  return (
    <span className="inline-flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={toggle}
        disabled={busy}
        aria-pressed={following}
        className={`inline-flex items-center gap-1.5 rounded-full font-bold transition-colors disabled:opacity-60 ${pad} ${
          following
            ? "border border-gray-300 dark:border-zinc-700 text-gray-700 dark:text-gray-300 hover:border-red-400 hover:text-red-600"
            : "text-white bg-emerald-600 hover:bg-emerald-700"
        }`}
      >
        {following ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />}
        {following ? "Following" : "Follow"}
      </button>
      {error && <span role="alert" className="text-[11px] text-red-600">{error}</span>}
    </span>
  );
}
