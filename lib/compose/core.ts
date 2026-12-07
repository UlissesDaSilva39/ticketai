// GRID Compose Room: pure helpers (unit-tested). A compose track is a Writers Room song
// with musical parts (melody, chords, bass…) that play together, and notes on exact bars.

export const PART_TYPES = [
  { id: "melody", label: "Melody", short: "Melody" },
  { id: "chords", label: "Chords / harmony", short: "Chords" },
  { id: "bass", label: "Bass", short: "Bass" },
  { id: "drums", label: "Drums / percussion", short: "Drums" },
  { id: "guitar", label: "Guitar", short: "Guitar" },
  { id: "accompaniment", label: "Strings / pads / accompaniment", short: "Strings" },
  { id: "vocals", label: "Vocals / topline", short: "Vocals" },
  { id: "fx", label: "Sound design / FX", short: "FX" },
  { id: "full_mix", label: "Full mix", short: "Full mix" },
] as const;
export type PartType = (typeof PART_TYPES)[number]["id"];
export const isPartType = (v: unknown): v is PartType => typeof v === "string" && PART_TYPES.some((p) => p.id === v);
export const partLabel = (p: string) => PART_TYPES.find((x) => x.id === p)?.label ?? p;
export const partShort = (p: string) => PART_TYPES.find((x) => x.id === p)?.short ?? p;
/** Parts that can be asked for ("wanted") on a track. A full mix isn't a part people play. */
export const WANTABLE: PartType[] = PART_TYPES.map((p) => p.id).filter((p) => p !== "full_mix");

export const METERS = [2, 3, 4, 5, 6, 7, 9, 12] as const;
export const isMeter = (v: unknown): v is number => typeof v === "number" && (METERS as readonly number[]).includes(v);
export const MAX_PARTS = 24;

/** Seconds in one bar at this tempo and time signature (beats per bar). */
export const secondsPerBar = (bpm: number, meter = 4) => (60 / bpm) * meter;

/** Bar and beat (both counted from 1) at a time in seconds. */
export function toBarBeat(seconds: number, bpm: number, meter = 4): { bar: number; beat: number } {
  const beats = Math.max(0, Math.floor(seconds / (60 / bpm) + 1e-6));
  return { bar: Math.floor(beats / meter) + 1, beat: (beats % meter) + 1 };
}

/** Time in seconds at the start of a bar and beat (both from 1). */
export const toSeconds = (bar: number, beat: number, bpm: number, meter = 4) => ((Math.max(1, bar) - 1) * meter + (Math.max(1, beat) - 1)) * (60 / bpm);

/** "Bar 16 · 3" */
export const barLabel = (bar: number, beat?: number | null) => (beat ? `Bar ${bar} · ${beat}` : `Bar ${bar}`);

/** Checks a note's position. Returns an error message, or null when fine. */
export function checkPosition(bar: unknown, beat: unknown, meter = 4): string | null {
  if (!Number.isInteger(bar) || (bar as number) < 1 || (bar as number) > 9999) return "Choose a bar from 1.";
  if (!Number.isInteger(beat) || (beat as number) < 1 || (beat as number) > meter) return `Choose a beat from 1 to ${meter}.`;
  return null;
}

/** Cleans a "parts wanted" list: known parts only, no duplicates. */
export const cleanWanted = (v: unknown): PartType[] => (Array.isArray(v) ? [...new Set(v.filter((x): x is PartType => isPartType(x) && x !== "full_mix"))] : []);

/** Which parts can be heard: if any are soloed, only those; otherwise everything not muted. */
export function audible(ids: string[], muted: Set<string>, solo: Set<string>): Set<string> {
  return new Set(ids.filter((id) => (solo.size ? solo.has(id) : !muted.has(id))));
}
