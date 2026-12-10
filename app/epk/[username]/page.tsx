import { notFound, redirect } from "next/navigation";
import { after } from "next/server";
import { headers } from "next/headers";
import { rateLimit } from "@/lib/rate-limit";
import type { Metadata } from "next";
import { createServerSupabase } from "@/lib/supabase/server";
import { loadEpk, recordView } from "@/lib/epk/server";
import EpkView from "@/components/epk/EpkView";

export const dynamic = "force-dynamic";
const OK = /^[A-Za-z0-9_.-]{1,40}$/;

export async function generateMetadata({ params }: { params: Promise<{ username: string }> }): Promise<Metadata> {
  const { username } = await params;
  if (!OK.test(username)) return { title: "EPK" };
  const e = await loadEpk(username, null);
  return e ? { title: `${e.name}: EPK`, description: (e.bio ?? e.headline).slice(0, 160), openGraph: { title: `${e.name} · GRID EPK`, description: (e.bio ?? e.headline).slice(0, 160), images: e.avatar ? [e.avatar] : undefined } } : { title: "EPK" };
}

// Public EPK for promoters and venues: no login needed to view it.
export default async function PublicEpkPage({ params, searchParams }: { params: Promise<{ username: string }>; searchParams: Promise<{ preview?: string }> }) {
  const { username } = await params;
  const { preview } = await searchParams;
  if (!OK.test(username)) notFound();
  const supabase = await createServerSupabase();
  // Who's looking, and the shared public copy, at the same time.
  const [{ data: { user } }, shared] = await Promise.all([supabase.auth.getUser(), loadEpk(username, null)]);
  const e = user ? await loadEpk(username, user.id) : shared;
  if (!e) notFound();
  // The owner sees their editor at /epk, or this page exactly as promoters do with ?preview=1.
  const ownerPreview = !!e.owner;
  if (e.owner) {
    if (preview !== "1") redirect("/epk");
    e.owner = null;
  } else {
    const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    // Anonymous visits count once per visitor per day, so the numbers can't be inflated by refreshing.
    // Counted after the page is sent, so visitors don't wait for it.
    if (user || rateLimit(`epk-view:${ip}:${e.id}`, 1, 864e5).ok) {
      const ownerId = e.id, viewerId = user?.id ?? null;
      after(() => recordView(ownerId, viewerId).catch(() => undefined));
    }
  }
  return <div className="bg-[#f4f2ee] dark:bg-black min-h-[calc(100vh-56px)]"><EpkView e={e} signedIn={!!user} ownerPreview={ownerPreview} /></div>;
}
