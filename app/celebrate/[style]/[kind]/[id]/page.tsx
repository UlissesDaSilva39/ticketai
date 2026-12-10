import { notFound, redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { isKind, isStyle, targetHref } from "@/lib/messages/celebrate";

export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// /celebrate/<style>/<kind>/<id> : the link inside a celebration message. Opens the thing being celebrated.
export default async function CelebrateLink({ params }: { params: Promise<{ style: string; kind: string; id: string }> }) {
  const { style, kind, id } = await params;
  if (!isStyle(style) || !isKind(kind) || !UUID.test(id)) notFound();
  if (kind === "birthday" || kind === "general") {
    const { data } = await createAdminClient().from("profiles").select("username").eq("id", id).maybeSingle();
    if (!data?.username) notFound();
    redirect(`/u/${data.username}`);
  }
  redirect(targetHref(kind, id));
}
