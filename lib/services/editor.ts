// Plain module: the listing editor's shape and default values (usable from server pages).
import { TIERS, type Cancellation, type ServiceCategory, type Tier } from "./catalog";

export type Pkg = { tier: Tier; on: boolean; name: string; price: string; delivery_days: string; revisions: string; hours: string; includes: string };
export type EditorInitial = {
  id?: string;
  category: ServiceCategory;
  specialty: string;
  title: string;
  description: string;
  genres: string[];
  mode: "remote" | "onsite" | "both";
  city: string;
  travel_km: string;
  equipment: string;
  cover_url: string | null;
  portfolio: string[];
  faq: { q: string; a: string }[];
  packages: Pkg[];
  addons: { name: string; price: string }[];
  cancellation: Cancellation;
};

export const EMPTY_LISTING: EditorInitial = {
  category: "engineer",
  specialty: "",
  title: "",
  description: "",
  genres: [],
  mode: "remote",
  city: "",
  travel_km: "25",
  equipment: "",
  cover_url: null,
  portfolio: [""],
  faq: [],
  packages: TIERS.map((t, i) => ({ tier: t.id, on: i === 0, name: t.label, price: "", delivery_days: ["5", "4", "3"][i], revisions: ["1", "2", "3"][i], hours: ["2", "4", "6"][i], includes: "" })),
  addons: [],
  cancellation: "moderate",
};

