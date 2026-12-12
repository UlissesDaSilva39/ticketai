import Link from "next/link";

const card = "bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 shadow-sm";
export const NAV = [["Account", "/settings/account"], ["Notifications", "/settings/notifications"], ["Privacy", "/settings/privacy"], ["Payments", "/settings/payments"], ["Plan & billing", "/settings/subscriptions"]] as const;

/** The same three-column Settings layout as Plan & billing: menu, page, helpful cards. */
export default function SettingsShell({ active, children, rail }: { active: string; children: React.ReactNode; rail?: React.ReactNode }) {
  return (
    <div className="bg-[#f4f2ee] dark:bg-black min-h-screen">
      <div className="mx-auto max-w-[1280px] px-4 py-6 grid grid-cols-12 gap-6">
        <aside className="col-span-12 lg:col-span-3">
          <nav aria-label="Settings" className={`${card} p-3`}>
            <p className="px-2 py-1 text-xs font-bold text-gray-500 uppercase tracking-wider">Settings</p>
            <ul>{NAV.map(([t, h]) => <li key={h}><Link href={h} aria-current={h === active ? "page" : undefined} className={`block px-2 py-2 rounded-lg text-sm font-semibold ${h === active ? "bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-400" : "text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-zinc-800"}`}>{t}</Link></li>)}</ul>
          </nav>
        </aside>
        <main className="col-span-12 lg:col-span-6 space-y-4 min-w-0">{children}</main>
        <aside className="col-span-12 lg:col-span-3 space-y-3">{rail}</aside>
      </div>
    </div>
  );
}
export const settingsCard = card;
