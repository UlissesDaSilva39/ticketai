import { Cable, Disc3, Drum, Guitar, Mic, Music, Piano, SlidersVertical, Speaker, Spotlight, type LucideIcon } from "lucide-react";

// GRID-style outline icons for the gear sections (replaces the emojis).
const ICONS: Record<string, LucideIcon> = {
  guitars: Guitar,
  keys: Piano,
  drums: Drum,
  dj: Disc3,
  studio: Mic,
  live: Speaker,
  lighting: Spotlight,
  amps: SlidersVertical,
  band: Music,
  accessories: Cable,
};

export default function DeptIcon({ dept, className = "w-5 h-5" }: { dept: string | null | undefined; className?: string }) {
  const Icon = (dept && ICONS[dept]) || SlidersVertical;
  return <Icon className={className} strokeWidth={1.75} aria-hidden="true" />;
}
