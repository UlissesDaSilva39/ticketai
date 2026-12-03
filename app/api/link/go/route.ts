import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { clientIp } from "@/lib/rate-limit";
import { isBot, profileLink, referrerHost, visitorHash } from "@/lib/link/core";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f-]{36}$/i;

// GET /api/link/go?u=<page owner id>&t=<target>
// Counts a click on a GRID Link, then sends the visitor on. The destination is
// always looked up on the server (never taken from the URL), so this can't be
// used to redirect people to someone else's site.
export async function GET(req: NextRequest) {
  const u = req.nextUrl.searchParams.get("u") ?? "";
  const t = req.nextUrl.searchParams.get("t") ?? "";
  const home = new URL("/", req.url);
  if (!UUID.test(u)) return NextResponse.redirect(home);
  const admin = createAdminClient();

  let dest: string | null = null;
  let label = "";
  if (t === "featured") {
    const { data } = await admin.from("link_pages").select("featured_url, featured_title").eq("user_id", u).maybeSingle();
    dest = data?.featured_url ?? null;
    label = data?.featured_title || "Featured";
  } else if (t.startsWith("platform:")) {
    const k = t.slice(9);
    const bases: Record<string, string> = { spotify: "https://open.spotify.com/artist/", youtube: "https://youtube.com/@", soundcloud: "https://soundcloud.com/", instagram: "https://instagram.com/" };
    if (bases[k]) {
      const { data } = await admin.from("profiles").select(k).eq("id", u).maybeSingle();
      dest = profileLink((data as Record<string, string | null> | null)?.[k], bases[k]);
      label = k[0].toUpperCase() + k.slice(1);
    }
  } else if (t.startsWith("event:") && UUID.test(t.slice(6))) {
    const { data } = await admin.from("events").select("id, title").eq("id", t.slice(6)).eq("organizer_id", u).maybeSingle();
    if (data) [dest, label] = [new URL(`/events/${data.id}`, req.url).toString(), `Tickets: ${data.title}`];
  } else if (t.startsWith("product:") && UUID.test(t.slice(8))) {
    const { data } = await admin.from("marketplace_listings").select("id, title").eq("id", t.slice(8)).eq("seller_id", u).maybeSingle();
    if (data) [dest, label] = [new URL(`/marketplace?listing=${data.id}`, req.url).toString(), data.title];
  } else if (UUID.test(t)) {
    const { data } = await admin.from("link_items").select("url, title").eq("id", t).eq("user_id", u).eq("active", true).maybeSingle();
    if (data) [dest, label] = [data.url, data.title];
  }

  if (!dest) {
    const { data } = await admin.from("profiles").select("username").eq("id", u).maybeSingle();
    return NextResponse.redirect(data?.username ? new URL(`/@${data.username}`, req.url) : home);
  }

  const ua = req.headers.get("user-agent");
  if (!isBot(ua)) {
    await admin
      .from("link_events")
      .insert({ page_user_id: u, type: "click", target: t.slice(0, 60), label: label.slice(0, 120), referrer: referrerHost(req.headers.get("referer"), req.nextUrl.host), visitor_hash: visitorHash(clientIp(req.headers), ua ?? "", u) })
      .then(({ error }) => error && console.error("[link click]", error.message), () => undefined);
  }
  const res = NextResponse.redirect(dest, 302);
  res.headers.set("Cache-Control", "no-store");
  res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  return res;
}
