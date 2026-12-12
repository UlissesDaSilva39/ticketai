import Link from "next/link";

const card = "bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 shadow-sm";
export const NAV = [["Account", "/settings/account"], ["Notifications", "/settings/notifications"], ["Privacy", "/settings/privacy"], ["Payments", "/settings/payments"], ["Plan & billing", "/settings/subscriptions"]] as const;
export const INFO_NAV = [["About GRID", "/settings?tab=about"], ["Accessibility", "/settings?tab=accessibility"], ["Help Center", "/settings?tab=help"], ["Privacy & Terms", "/settings?tab=privacy"], ["Ad Choices", "/settings?tab=ad"], ["Advertise on GRID", "/settings?tab=advertising"], ["Business Services", "/settings?tab=business"], ["Get the GRID app", "/settings?tab=app"]] as const;

function Item({ t, h, active }: { t: string; h: string; active: string }) {
  const on = h === active;
  return <li><Link href={h} scroll={false} aria-current={on ? "page" : undefined} className={`block px-2 py-2 rounded-lg text-sm font-semibold ${on ? "bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-400" : "text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-zinc-800"}`}>{t}</Link></li>;
}

/** The same three-column Settings layout as Plan & billing: menu, page, helpful cards. */
export default function SettingsShell({ active, children, rail }: { active: string; children: React.ReactNode; rail?: React.ReactNode }) {
  return (
    <div className="bg-[#f4f2ee] dark:bg-black min-h-screen">
      <div className="mx-auto max-w-[1280px] px-4 py-6 grid grid-cols-12 gap-6">
        <aside className="col-span-12 lg:col-span-3">
          <nav aria-label="Settings" className={`${card} p-3`}>
            <p className="px-2 py-1 text-xs font-bold text-gray-500 uppercase tracking-wider">Settings</p>
            <ul>{NAV.map(([t, h]) => <Item key={h} t={t} h={h} active={active} />)}</ul>
            <p className="px-2 pt-3 pb-1 mt-2 border-t border-gray-100 dark:border-zinc-800 text-xs font-bold text-gray-500 uppercase tracking-wider">Help &amp; info</p>
            <ul>{INFO_NAV.map(([t, h]) => <Item key={h} t={t} h={h} active={active} />)}</ul>
          </nav>
        </aside>
        <main className="col-span-12 lg:col-span-6 space-y-4 min-w-0">{children}</main>
        <aside className="col-span-12 lg:col-span-3 space-y-3">{rail}</aside>
      </div>
    </div>
  );
}
export const settingsCard = card;
