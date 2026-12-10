import { redirect } from "next/navigation";
import Link from "next/link";
import { createServerSupabase } from "@/lib/supabase/server";
import { isAdmin } from "@/lib/auth/require-admin";
import TermsAdmin from "@/components/trust/TermsAdmin";

export const dynamic = "force-dynamic";
export const metadata = { title: "Price and fee changes · Admin" };

export default async function AdminTermsPage() {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  if (!(await isAdmin(user.id))) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-20 text-center">
        <h1 className="text-2xl font-bold">Admins only</h1>
        <Link href="/" className="text-emerald-700 underline">
          Go home
        </Link>
      </div>
    );
  }
  return (
    <div className="min-h-screen bg-gray-50 dark:bg-zinc-950 py-10 px-4">
      <div className="max-w-4xl mx-auto">
        <Link href="/admin" className="text-sm text-gray-500 hover:underline">
          ← Admin
        </Link>
        <h1 className="text-3xl font-bold text-gray-900 dark:text-white mt-2">Price and fee changes</h1>
        <p className="text-sm text-gray-600 dark:text-zinc-400 mt-1 max-w-2xl">
          Changes can&apos;t start sooner than 30 days. Members who joined before the start date keep the old terms for 12 months automatically. Notices go out in the app when you save, and by email the next morning.
        </p>
        <TermsAdmin />
      </div>
    </div>
  );
}
