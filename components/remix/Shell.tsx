import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Sidebar } from "@/components/sidebar/Sidebar";

/** GRID Remix sub-page layout: shared sidebar + content, with a link back to the Remix hub. */
export default function RemixShell({ children, wide = false }: { children: React.ReactNode; wide?: boolean }) {
  return (
    <div className="bg-[#f4f2ee] dark:bg-black min-h-[calc(100vh-56px)]">
      <div className="mx-auto max-w-[1400px] px-4 sm:px-6 py-6 grid grid-cols-12 gap-6">
        {!wide && <div className="hidden lg:block lg:col-span-3"><Sidebar /></div>}
        <main className={`col-span-12 ${wide ? "" : "lg:col-span-9"} space-y-4 min-w-0`}>
          <Link href="/remix" className="inline-flex items-center gap-1 text-sm font-bold text-emerald-700 dark:text-emerald-400 hover:underline"><ArrowLeft className="w-4 h-4" aria-hidden="true" />GRID Remix</Link>
          {children}
        </main>
      </div>
    </div>
  );
}
