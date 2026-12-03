import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { BadgeCheck, Disc3, ExternalLink, Globe, MapPin, Music2 } from "lucide-react";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { PUBLIC_ARTIST_COLUMNS } from "@/lib/db/public-columns";
import FollowToggle from "@/components/follow/FollowToggle";

// A real artist page. It used to show the same hard-coded sample profile for
// every artist. Artists with a GRID account open their member profile; listed
// artists without one get this page, built from their own record.
export const dynamic = "force-dynamic";

type Artist = {
  id: string; owner_id: string | null; slug: string | null; name: string | null; genre: string | null; city: string | null; country: string | null;
  bio: string | null; avatar_url: string | null; cover_image: string | null; verified: boolean | null; website: string | null; spotify: string | null; instagram: string | null;
};

const UUID = /^[0-9a-f-]{36}$/i;

async function load(slug: string) {
  const admin = createAdminClient();
  const q = admin.from("artists").select(PUBLIC_ARTIST_COLUMNS);
  const { data } = await (UUID.test(slug) ? q.eq("id", slug) : q.eq("slug", slug)).maybeSingle();
  return data as unknown as Artist | null;
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const a = await load((await params).slug).catch(() => null);
  if (!a?.name) return { title: "Artist | GRID" };
  return { title: `${a.name} | GRID`, description: (a.bio || [a.genre, a.city].filter(Boolean).join(" · ") || "Artist on GRID").slice(0, 160) };
}

const link = (v: string | null, base: string) => (!v ? null : /^https?:\/\//i.test(v) ? v : `${base}${v.replace(/^@/, "")}`);

export default async function ArtistPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const a = await load(slug);
  if (!a) notFound();

  // Artists who run their own GRID account: their member profile is the real page.
  if (a.owner_id) {
    const { data: owner } = await createAdminClient().from("profiles").select("username, is_public").eq("id", a.owner_id).maybeSingle();
    if (owner?.username && owner.is_public !== false) redirect(`/u/${owner.username}`);
  }

  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  let following = false;
  if (user) {
    const { data } = await supabase.from("follows").select("id").eq("follower_id", user.id).eq("target_type", "artist").eq("target_id", a.id).maybeSingle();
    following = !!data;
  }
  const name = a.name || "Artist";
  const links = [
    { href: link(a.spotify, "https://open.spotify.com/artist/"), label: "Spotify", Icon: Music2 },
    { href: link(a.instagram, "https://instagram.com/"), label: "Instagram", Icon: ExternalLink },
    { href: a.website ? (/^https?:\/\//.test(a.website) ? a.website : `https://${a.website}`) : null, label: "Website", Icon: Globe },
  ].filter((l) => l.href) as { href: string; label: string; Icon: typeof Globe }[];

  return (
    <div className="bg-gray-50 dark:bg-zinc-950 min-h-screen pb-12">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-6 space-y-6">
        <section className="bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 shadow-sm overflow-hidden">
          <div className="relative h-36 sm:h-48 bg-gradient-to-br from-emerald-700 via-emerald-800 to-zinc-950">
            {a.cover_image && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={a.cover_image} alt="" className="absolute inset-0 w-full h-full object-cover" />
            )}
          </div>
          <div className="px-5 sm:px-8 pb-6 flex flex-col sm:flex-row gap-4 sm:items-start">
            {a.avatar_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={a.avatar_url} alt={name} className="-mt-12 w-24 h-24 sm:w-28 sm:h-28 rounded-full object-cover ring-4 ring-white dark:ring-zinc-900 bg-white flex-none" />
            ) : (
              <span aria-hidden="true" className="-mt-12 w-24 h-24 sm:w-28 sm:h-28 rounded-full grid place-items-center bg-emerald-700 text-white text-3xl font-bold ring-4 ring-white dark:ring-zinc-900 flex-none">{name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase()}</span>
            )}
            <div className="flex-1 min-w-0 sm:pt-3">
              <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 dark:text-white flex items-center gap-2">{name}{a.verified && <BadgeCheck className="w-6 h-6 text-emerald-600" aria-label="Verified" />}</h1>
              <p className="text-sm text-gray-500 mt-1 flex flex-wrap gap-x-2">
                {a.genre && <span className="inline-flex items-center gap-1"><Disc3 className="w-3.5 h-3.5" aria-hidden="true" />{a.genre}</span>}
                {(a.city || a.country) && <span className="inline-flex items-center gap-1"><MapPin className="w-3.5 h-3.5" aria-hidden="true" />{[a.city, a.country].filter(Boolean).join(", ")}</span>}
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <FollowToggle targetType="artist" targetId={a.id} initialFollowing={following} signedIn={!!user} loginRedirect={`/artists/${slug}`} size="md" />
              </div>
            </div>
          </div>
        </section>

        <section className="bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 shadow-sm p-5 sm:p-6">
          <h2 className="text-lg font-bold text-gray-900 dark:text-white">About</h2>
          <p className="mt-2 text-gray-700 dark:text-gray-300 whitespace-pre-line">{a.bio || `${name} hasn't added a bio yet.`}</p>
          {links.length > 0 && (
            <ul className="mt-4 flex flex-wrap gap-2">
              {links.map(({ href, label, Icon }) => (
                <li key={label}><a href={href} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-sm font-semibold border border-gray-300 dark:border-zinc-700 text-gray-700 dark:text-gray-300 hover:border-emerald-500"><Icon className="w-4 h-4" aria-hidden="true" /> {label}</a></li>
              ))}
            </ul>
          )}
        </section>

        <p className="text-xs text-gray-500 text-center">Is this you? <Link href="/contact" className="underline hover:text-emerald-700">Contact GRID</Link> to claim and manage this page.</p>
      </div>
    </div>
  );
}
