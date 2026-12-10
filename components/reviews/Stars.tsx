import { Star } from "lucide-react";

/** Read-only stars (rounded to the nearest whole star). */
export default function Stars({ n, size = "w-4 h-4", label }: { n: number; size?: string; label?: string }) {
  const r = Math.round(n);
  return (
    <span className="inline-flex gap-0.5" role="img" aria-label={label ?? `${n.toFixed(1)} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => <Star key={i} aria-hidden="true" className={`${size} ${i <= r ? "fill-amber-400 text-amber-400" : "text-gray-300 dark:text-zinc-600"}`} />)}
    </span>
  );
}
