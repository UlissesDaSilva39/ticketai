import { test } from "node:test";
import assert from "node:assert/strict";
import { epkPdf, pdfText, storageImage } from "../../lib/epk/pdf";
import type { Epk } from "../../lib/epk/server";

const base: Epk = {
  id: "u1", username: "mayao", name: "Maya Okafor", avatar: null, cover: null, headline: "Artist · Afrobeats · London", bio: "Singer and DJ from south London.", pro: true,
  tagline: "Artist", city: "London", genres: ["Afrobeats", "R&B"], links: [{ key: "spotify", label: "Spotify", href: "https://open.spotify.com/artist/x" }],
  stats: { followers: 12400, gigs: 12, rating: 4.9, reviews: 31, licences: 3, remixes: 0 },
  tracks: [{ id: "t1", title: "Lagos Nights", audio: null, kind: "post", href: null, note: null, action: null }],
  services: [{ id: "s1", title: "DJ set", fromPence: 25000, rating: 4.9, reviews: 31 }], fromPence: 25000,
  upcoming: [], press: { highlights: [], photos: [], riderUrl: null, venues: [], contact: null, travels: null, available: true }, reach: { spotify: null, youtube: null }, calendar: [], owner: null,
};
const pages = (b: Buffer) => (b.toString("latin1").match(/\/Type \/Page\b/g) ?? []).length;

test("epk pdf: text the built-in fonts can't draw is cleaned, accents kept", () => {
  assert.equal(pdfText("Café Ọlá 🎤 “live”"), "Café Olá  “live”");
  assert.equal(pdfText("Zoë – £250"), "Zoë – £250");
});

test("epk pdf: only images from GRID storage are fetched", async () => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://abc.supabase.co";
  assert.equal(await storageImage("https://evil.example.com/a.png", "https://abc.supabase.co"), null);
  assert.equal(await storageImage("http://169.254.169.254/latest", "https://abc.supabase.co"), null);
  assert.equal(await storageImage("https://abc.supabase.co/rest/v1/profiles", "https://abc.supabase.co"), null);
  assert.equal(await storageImage("not a url", "https://abc.supabase.co"), null);
  assert.equal(await storageImage(null, "https://abc.supabase.co"), null);
});

test("epk pdf: a simple press kit is one page", async () => {
  const b = await epkPdf(base, "https://grid.example");
  assert.equal(b.subarray(0, 5).toString(), "%PDF-");
  assert.equal(pages(b), 1);
});

test("epk pdf: gigs, photos and a full press kit go on to page 2 without breaking", async () => {
  const long = "Long highlight text that wraps over a couple of lines in the narrow column of the press kit. ".repeat(2);
  const full: Epk = {
    ...base, name: "Ọlámídé “The Voice” Adébáyọ̀ 🎤", bio: "word ".repeat(400),
    links: Array.from({ length: 6 }, (_, i) => ({ key: `k${i}`, label: `Link ${i}`, href: `https://example.com/${i}` })),
    tracks: Array.from({ length: 6 }, (_, i) => ({ id: `t${i}`, title: `Track ${i}`, audio: null, kind: "licence" as const, href: null, note: "License from £20", action: "License" })),
    services: Array.from({ length: 6 }, (_, i) => ({ id: `s${i}`, title: `Service with a fairly long name ${i}`, fromPence: 1000 * (i + 1), rating: null, reviews: 0 })),
    upcoming: Array.from({ length: 4 }, (_, i) => ({ id: `g${i}`, kind: "event" as const, title: `Gig ${i}`, when: new Date(Date.UTC(2027, 0, 9 + i, 20)).toISOString(), where: "Jazz Café, London", href: "/events/x" })),
    press: { highlights: Array.from({ length: 6 }, (_, i) => ({ text: `${i} ${long}`, url: "https://mixmag.net/a" })), photos: ["https://images.example.com/a.jpg"], riderUrl: "https://example.com/rider.pdf" },
  };
  const b = await epkPdf(full, "https://grid.example");
  assert.ok(pages(b) >= 2 && pages(b) <= 3, `pages: ${pages(b)}`);
});
