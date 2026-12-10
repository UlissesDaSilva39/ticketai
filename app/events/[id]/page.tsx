import { notFound, permanentRedirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

// Old links (/events/<id>) open the real event page (/event/<id>).
// This address used to show a demo page with made-up prices, availability and resale tickets.
export default async function EventsLink({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (/^[0-9a-f-]{36}$/i.test(id)) permanentRedirect(`/event/${id}`);
  // Some older links use the event's slug.
  if (/^[a-z0-9-]{1,120}$/i.test(id)) {
    const { data, error } = await createAdminClient().from("events").select("id").eq("slug", id).maybeSingle();
    if (!error && data?.id) permanentRedirect(`/event/${data.id}`);
  }
  notFound();
}
