import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Sidebar } from "@/components/sidebar/Sidebar";

/** Writers Room sub-page layout: shared sidebar + content, with a link back to the Writers Room. */
export default function WritersShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-[#f4f2ee] dark:bg-black min-h-[calc(100vh-56px)]">
      <div className="mx-auto max-w-[1400px] px-4 sm:px-6 py-6 grid grid-cols-12 gap-6">
        <div className="hidden lg:block lg:col-span-3"><Sidebar /></div>
        <main className="col-span-12 lg:col-span-9 space-y-4 min-w-0">
          <Link href="/writers" className="inline-flex items-center gap-1 text-sm font-bold text-emerald-700 dark:text-emerald-400 hover:underline"><ArrowLeft className="w-4 h-4" aria-hidden="true" />Writers Room</Link>
          {children}
        </main>
      </div>
    </div>
  );
}
