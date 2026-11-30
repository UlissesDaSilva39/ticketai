import { Sidebar } from "@/components/sidebar/Sidebar";

// Venue pages use the same left sidebar as Home and Discover (profile card + shortcuts).
export default function VenuesLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-gray-50 dark:bg-zinc-950 min-h-screen">
      <div className="mx-auto max-w-[1400px] px-4 sm:px-6 py-6 grid grid-cols-12 gap-6">
        <aside className="col-span-12 lg:col-span-3 hidden lg:block">
          <div className="lg:sticky lg:top-20">
            <Sidebar />
          </div>
        </aside>
        <main className="col-span-12 lg:col-span-9 min-w-0 rounded-2xl overflow-hidden">{children}</main>
      </div>
    </div>
  );
}
