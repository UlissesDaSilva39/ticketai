"use client";

// Share a profile: the phone's share sheet when available, otherwise copy the link.
import { useState } from "react";
import { Check, Share2 } from "lucide-react";

export default function ShareProfile({ path, name, className }: { path: string; name: string; className?: string }) {
  const [copied, setCopied] = useState(false);

  async function share() {
    const url = `${window.location.origin}${path}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: `${name} on GRID`, text: `Check out ${name} on GRID`, url });
        return;
      } catch {
        /* cancelled: fall back to copying */
      }
    }
    await navigator.clipboard?.writeText(url).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <button type="button" onClick={share} className={className}>
      {copied ? <Check className="w-4 h-4" aria-hidden="true" /> : <Share2 className="w-4 h-4" aria-hidden="true" />}
      {copied ? "Link copied" : "Share"}
    </button>
  );
}
