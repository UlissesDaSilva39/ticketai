import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAdmin } from "@/lib/auth/require-admin";
import Stars from "@/components/reviews/Stars";

export const dynamic = "force-dynamic";
export const metadata = { title: "Review | GRID admin" };

// A reported review, for the GRID team (reports are actioned from /admin/reports: actioned = taken down).
export default async function AdminReviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { data: { user } } = await (await createServerSupabase()).auth.getUser();
  if (!user) redirect(`/login?redirect=/admin/reviews/${id}`);
  if (!(await isAdmin(user.id))) redirect("/unauthorized");
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const admin = createAdminClient();
  const { data: r } = await admin.from("reviews").select("*").eq("id", id).maybeSingle();
  if (!r) notFound();
  const { data: people } = await admin.from("profiles").select("id, full_name, username").in("id", [r.reviewer_id, r.subject_id]);
  const P = new Map((people ?? []).map((p) => [p.id, p]));
  const who = (pid: string) => { const p = P.get(pid); return p ? `${p.full_name ?? p.username} (@${p.username ?? "?"})` : pid; };
  return (
    <div className="min-h-screen bg-gray-50 dark:bg-zinc-950 py-10 px-4">
      <div className="max-w-2xl mx-auto bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 p-6">
        <Link href="/admin/reports" className="text-sm text-gray-500">&larr; Reports</Link>
        <h1 className="mt-2 text-xl font-bold">Review · {r.status === "removed" ? "taken down" : "visible"}</h1>
        <p className="mt-2 text-sm text-gray-600 dark:text-gray-400">By {who(r.reviewer_id)} about {who(r.subject_id)} · {r.item_title} · {r.direction === "buyer_to_seller" ? "buyer → seller" : "seller → buyer"}</p>
        <p className="mt-3"><Stars n={r.rating} /></p>
        {r.tags?.length > 0 && <p className="mt-1 text-xs">{(r.tags as string[]).join(" · ")}</p>}
        <p className="mt-2 whitespace-pre-line">{r.body ?? "(no text)"}</p>
        {r.reply && <p className="mt-3 border-l-2 pl-3 text-sm"><b>Reply:</b> {r.reply}</p>}
        <p className="mt-4 text-xs text-gray-500">GRID only removes abuse (harassment, hate, personal data, spam, reviews unrelated to the order). Mark the report &ldquo;actioned&rdquo; to take this review down; &ldquo;reopen&rdquo; puts it back.</p>
      </div>
    </div>
  );
}
