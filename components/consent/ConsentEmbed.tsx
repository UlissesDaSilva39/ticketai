"use client";

import { useState } from "react";
import { Play } from "lucide-react";
import { providerName, saveConsent, useConsent } from "@/lib/consent";

type Props = React.IframeHTMLAttributes<HTMLIFrameElement> & { src: string; title: string; height?: number | string };

/**
 * A third-party player (YouTube, Twitch, Spotify, SoundCloud) that only loads once
 * cookies are allowed, or when the visitor clicks to load this one.
 */
export default function ConsentEmbed({ src, title, height, className, style, ...rest }: Props) {
  const consent = useConsent();
  const [once, setOnce] = useState(false);
  if (consent === "all" || once) {
    return <iframe src={src} title={title} height={height} className={className} style={style} {...rest} />;
  }
  const name = providerName(src);
  return (
    <div
      className={`flex flex-col items-center justify-center gap-2 text-center bg-zinc-900 text-white p-4 ${className ?? ""}`}
      style={{ minHeight: typeof height === "number" ? height : height ? Number(height) || 120 : 120, ...style }}
    >
      <button type="button" onClick={() => setOnce(true)} className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-emerald-600 hover:bg-emerald-700 text-sm font-bold">
        <Play className="w-4 h-4" aria-hidden="true" /> Load {name}
      </button>
      <p className="text-xs text-white/70 max-w-xs">
        {name} may set cookies.{" "}
        <button type="button" onClick={() => saveConsent("all")} className="underline hover:text-white">
          Always allow players
        </button>
      </p>
    </div>
  );
}
