import Link from "next/link";
import { Headphones, MapPin, Music2, Rocket, Sliders, Star } from "lucide-react";
import { CATEGORIES, gbp, type ServiceCategory } from "@/lib/services/catalog";
import PromoSeen from "@/components/promote/PromoSeen";

export type ServiceCardData = {
  id: string;
  category: ServiceCategory;
  specialty: string;
  title: string;
  mode: string;
  city: string | null;
  coverUrl: string | null;
  fromPence: number;
  rating: number;
  ratingCount: number;
  badges: string[];
  promoted?: boolean;
  seller: { name: string; avatar: string | null } | null;
};

const ICON = { musician: Music2, engineer: Sliders, dj: Headphones };

export default function ServiceCard({ s }: { s: ServiceCardData }) {
  const Icon = ICON[s.category];
  return (
    <Link href={`/services/${s.id}`} className="group w-full flex flex-col bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 overflow-hidden hover:border-emerald-400 hover:shadow-md transition">
      <div className="relative aspect-[16/10] bg-gradient-to-br from-emerald-600 via-emerald-800 to-zinc-950 grid place-items-center">
        {s.coverUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={s.coverUrl} alt="" loading="lazy" className="absolute inset-0 w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500" />
        ) : (
          <Icon className="w-12 h-12 text-white/80" aria-hidden="true" />
        )}
        <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-black/60 backdrop-blur text-white text-[11px] font-bold">{s.specialty}</span>
        {s.promoted && <><span className="absolute top-2 right-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/60 backdrop-blur text-white text-[11px] font-bold"><Rocket className="w-3 h-3" aria-hidden="true" /> Promoted</span><PromoSeen kind="service" id={s.id} /></>}
      </div>
      <div className="p-4 flex flex-col flex-1">
        <div className="flex items-center gap-2 text-xs text-gray-500">
          {s.seller?.avatar ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={s.seller.avatar} alt="" className="w-6 h-6 rounded-full object-cover" />
          ) : (
            <span className="w-6 h-6 rounded-full bg-emerald-700 text-white grid place-items-center text-[10px] font-bold">{(s.seller?.name ?? "G")[0]}</span>
          )}
          <span className="font-semibold text-gray-800 dark:text-gray-200 truncate">{s.seller?.name}</span>
          {s.badges.map((b) => <span key={b} className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/30 text-amber-800 dark:text-amber-300 font-bold text-[10px]">{b}</span>)}
        </div>
        <p className="mt-2 font-bold text-gray-900 dark:text-white line-clamp-2 group-hover:text-emerald-700 dark:group-hover:text-emerald-400">{s.title}</p>
        <div className="mt-2 flex items-center gap-3 text-xs text-gray-500">
          {s.ratingCount > 0 ? (
            <span className="inline-flex items-center gap-1 font-semibold text-gray-800 dark:text-gray-200"><Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" aria-hidden="true" /> {s.rating.toFixed(1)} <span className="text-gray-500 font-normal">({s.ratingCount})</span></span>
          ) : (
            <span className="font-semibold text-emerald-700 dark:text-emerald-400">New</span>
          )}
          {s.mode !== "remote" && s.city && <span className="inline-flex items-center gap-1 truncate"><MapPin className="w-3.5 h-3.5" aria-hidden="true" /> {s.city}</span>}
          {s.mode !== "onsite" && <span>Remote</span>}
        </div>
        <p className="mt-auto pt-3 text-sm text-gray-500">{CATEGORIES[s.category].label} · From <span className="text-lg font-bold text-gray-900 dark:text-white">{gbp(s.fromPence)}</span> <span className="text-[11px]">incl. fees</span></p>
      </div>
    </Link>
  );
}
