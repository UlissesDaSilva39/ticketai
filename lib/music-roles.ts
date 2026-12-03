// "Several roles per person": badges like Artist · Producer · Songwriter.
// Values must match the check constraint on profiles.music_roles
// (migration 20261218000000). Display-only: permissions still use profiles.role.

export const MUSIC_ROLES = [
  { value: "artist", label: "Artist" },
  { value: "producer", label: "Producer" },
  { value: "dj", label: "DJ" },
  { value: "songwriter", label: "Songwriter" },
  { value: "vocalist", label: "Vocalist" },
  { value: "musician", label: "Session musician" },
  { value: "composer", label: "Composer" },
  { value: "engineer", label: "Mix / mastering engineer" },
  { value: "manager", label: "Manager" },
  { value: "promoter", label: "Promoter" },
  { value: "a_and_r", label: "A&R" },
  { value: "label", label: "Label" },
  { value: "venue", label: "Venue" },
  { value: "booking_agent", label: "Booking agent" },
  { value: "publicist", label: "PR / publicist" },
  { value: "photographer", label: "Photographer" },
  { value: "videographer", label: "Videographer" },
  { value: "educator", label: "Teacher / educator" },
] as const;

export const MAX_MUSIC_ROLES = 6;
export type MusicRole = (typeof MUSIC_ROLES)[number]["value"];

/** Keeps only known roles, no repeats, at most 6. */
export function cleanMusicRoles(values: unknown[]): MusicRole[] {
  const allowed = new Set<string>(MUSIC_ROLES.map((r) => r.value));
  return [...new Set(values.map(String).filter((v) => allowed.has(v)))].slice(0, MAX_MUSIC_ROLES) as MusicRole[];
}

export function musicRoleLabels(values: string[] | null | undefined) {
  const list = cleanMusicRoles(values ?? []);
  return list.map((v) => MUSIC_ROLES.find((r) => r.value === v)!);
}
