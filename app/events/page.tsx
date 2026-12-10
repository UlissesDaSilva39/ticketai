import { redirect } from "next/navigation";

// The Events page now shows real GRID events (Discover · Events). Filters in the link are kept.
export default async function EventsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(await searchParams)) if (typeof v === "string") q.set(k, v);
  redirect(`/discover/events${q.size ? `?${q}` : ""}`);
}
