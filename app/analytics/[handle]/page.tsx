import { redirect } from "next/navigation";

// This page used to show the same made-up sample numbers for every artist.
// Real stats now live in Insights (for the artist) and on their GRID Link page.
export default async function AnalyticsRedirect({ params }: { params: Promise<{ handle: string }> }) {
  const { handle } = await params;
  redirect(/^[\w.-]{1,40}$/.test(handle) ? `/@${handle}` : "/insights");
}
