import Link from "next/link";
import { Building2 } from "lucide-react";
import { kindLabel, roleLabel, type Role } from "@/lib/orgs/core";
import type { Org } from "@/lib/orgs/server";

const TABS = [{ id: "", label: "Overview" }, { id: "contacts", label: "Contacts" }, { id: "tasks", label: "Tasks" }, { id: "calendar", label: "Calendar" }, { id: "contracts", label: "Contracts" }, { id: "team", label: "Team" }];

/** Header and tabs for one organisation (same look as the rest of GRID). */
export default function OrgShell({ org, role, tab, children }: { org: Org; role: Role; tab: string; children: React.ReactNode }) {
  return (
    <div className="bg-gray-50 dark:bg-gray-950 min-h-screen">
      <div className="mx-auto max-w-5xl px-6 py-6 space-y-4">
        <Link href="/workspace" className="text-sm text-gray-500 hover:underline">&larr; GRID Business</Link>
        <div className="flex items-center gap-3">
          <span className="w-14 h-14 rounded-2xl bg-emerald-600 text-white grid place-items-center" aria-hidden="true"><Building2 className="w-7 h-7" /></span>
          <div>
            <h1 className="text-3xl font-bold text-gray-900 dark:text-white">{org.name}</h1>
            <p className="text-sm text-gray-600 dark:text-gray-400">{[kindLabel(org.kind), org.city].filter(Boolean).join(" · ")} · you&apos;re {roleLabel(role)}</p>
          </div>
        </div>
        <nav aria-label="Organisation" className="flex gap-2 overflow-x-auto border-b border-gray-200 dark:border-gray-800">
          {TABS.map((t) => <Link key={t.id} href={`/workspace/${org.slug}${t.id ? `/${t.id}` : ""}`} aria-current={tab === t.id ? "page" : undefined} className={`px-4 py-2 -mb-px text-sm font-semibold border-b-2 ${tab === t.id ? "border-emerald-600 text-emerald-700 dark:text-emerald-400" : "border-transparent text-gray-600 hover:text-gray-900 dark:text-gray-400"}`}>{t.label}</Link>)}
        </nav>
        {children}
      </div>
    </div>
  );
}
