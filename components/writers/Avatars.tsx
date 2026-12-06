import { initials } from "@/lib/display";

export type Who = { id: string; name: string; username?: string | null; avatar?: string | null };

export function Face({ p, size = "w-6 h-6 text-[9px]" }: { p: Who; size?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  if (p.avatar) return <img src={p.avatar} alt="" title={p.name} className={`${size} rounded-full object-cover ring-2 ring-white dark:ring-zinc-900`} />;
  return <span title={p.name} className={`${size} rounded-full bg-emerald-700 text-white font-bold grid place-items-center ring-2 ring-white dark:ring-zinc-900`}>{initials(p.name)}</span>;
}

export function Faces({ people, max = 4 }: { people: Who[]; max?: number }) {
  return (
    <span className="flex -space-x-1.5" aria-label={people.map((p) => p.name).join(", ")}>
      {people.slice(0, max).map((p) => <Face key={p.id} p={p} />)}
      {people.length > max && <span className="w-6 h-6 rounded-full bg-gray-200 dark:bg-zinc-700 text-[9px] font-bold grid place-items-center ring-2 ring-white dark:ring-zinc-900">+{people.length - max}</span>}
    </span>
  );
}
