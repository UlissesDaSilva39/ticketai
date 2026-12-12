"use client";
import { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import PlanCard from "@/components/trust/PlanCard";
import NotificationSettingsForm from "@/components/trust/NotificationSettingsForm";
import SettingsShell, { settingsCard as card } from "@/components/settings/SettingsShell";
import { AboutTab, AccessibilityTab, AdChoices, Advertise, BusinessServices, GetApp, HelpCenter, PrivacyTerms } from "@/components/settings/HelpInfo";

// /settings?tab=… : the original tabs (old links keep working), now in GRID's Settings layout.
const INFO: Record<string, () => React.ReactNode> = {
  about: () => <AboutTab />, accessibility: () => <AccessibilityTab />, help: () => <HelpCenter />, privacy: () => <PrivacyTerms />,
  ad: () => <AdChoices />, advertising: () => <Advertise />, business: () => <BusinessServices />, app: () => <GetApp />,
};

function SettingsPageContent() {
  const tab = useSearchParams().get("tab") || "notifications";
  if (INFO[tab]) return <SettingsShell active={`/settings?tab=${tab}`}>{INFO[tab]()}</SettingsShell>;
  if (tab === "plan") {
    return (
      <SettingsShell active="/settings/subscriptions">
        <section className={`${card} p-5`}>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Your plan</h1>
          <div className="mt-4"><PlanCard empty={<div className="text-sm text-gray-600 dark:text-gray-400"><p className="mb-4">You&apos;re on GRID Free.</p><Link href="/settings/subscriptions" className="inline-block rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-5 py-2.5">See Pro and Premium</Link></div>} /></div>
        </section>
      </SettingsShell>
    );
  }
  return (
    <SettingsShell active="/settings/notifications">
      <section className={`${card} p-5`}>
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Manage notifications</h1>
        <p className="text-sm text-gray-500 mb-4">Choose what updates you want to receive on GRID, in the app and by email.</p>
        <NotificationSettingsForm />
      </section>
    </SettingsShell>
  );
}

// useSearchParams() needs a Suspense boundary for the production build.
export default function SettingsPage() {
  return (
    <Suspense fallback={null}>
      <SettingsPageContent />
    </Suspense>
  );
}
