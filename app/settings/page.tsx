"use client";
import { Suspense } from "react";
import { useState, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import PlanCard from "@/components/trust/PlanCard";
import NotificationSettingsForm from "@/components/trust/NotificationSettingsForm";

function SettingsPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab");
  
  const tabs = [
    { id: "notifications", label: "Manage notifications" },
    { id: "plan", label: "Your plan" },
    { id: "about", label: "About" },
    { id: "accessibility", label: "Accessibility" },
    { id: "help", label: "Help Center" },
    { id: "privacy", label: "Privacy & Terms" },
    { id: "ad", label: "Ad Choices" },
    { id: "advertising", label: "Advertising" },
    { id: "business", label: "Business Services" },
    { id: "app", label: "Get the GRID app" },
  ];

  const [activeTab, setActiveTab] = useState(tabParam || "notifications");

  // Update tab if URL changes
  useEffect(() => {
    if (tabParam && tabs.some(t => t.id === tabParam)) {
      setActiveTab(tabParam);
    }
  }, [tabParam]);

  return (
    <main className="min-h-screen bg-white text-black">
      <div className="mx-auto max-w-4xl px-6 py-16 flex flex-col md:flex-row gap-12">
        {/* Sidebar */}
        <div className="w-full md:w-64 shrink-0">
          <button onClick={() => router.back()} className="inline-flex items-center gap-2 text-sm font-medium text-gray-500 hover:text-black mb-8 transition-colors">
            <ArrowLeft className="w-4 h-4" /> Back
          </button>
          <ul className="space-y-1">
            {tabs.map((t) => (
              <li key={t.id}>
                <button
                  onClick={() => {
                    setActiveTab(t.id);
                    router.push(`/settings?tab=${t.id}`, { scroll: false });
                  }}
                  className={`w-full text-left px-4 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                    activeTab === t.id ? "bg-black text-white" : "text-gray-600 hover:bg-gray-100"
                  }`}
                >
                  {t.label}
                </button>
              </li>
            ))}
          </ul>
        </div>

        {/* Content */}
        <div className="flex-1">
          <h1 className="text-3xl font-black tracking-tight mb-6">
            {tabs.find(t => t.id === activeTab)?.label || "Settings"}
          </h1>
          <div className="rounded-2xl border border-gray-200 bg-white p-8 min-h-[300px]">
            {activeTab === "notifications" && (
              <div>
                <p className="text-sm text-gray-500 mb-6">Choose what updates you want to receive on GRID, in the app and by email.</p>
                <NotificationSettingsForm />
              </div>
            )}
            {activeTab === "plan" && (
              <PlanCard
                empty={
                  <div className="text-sm text-gray-600">
                    <p className="mb-4">You&apos;re on GRID Free.</p>
                    <Link href="/pro" className="inline-block rounded-full bg-black text-white font-bold px-5 py-2.5">
                      See Pro and Premium
                    </Link>
                  </div>
                }
              />
            )}
            {activeTab !== "notifications" && activeTab !== "plan" && (
              <div className="text-gray-500 text-sm leading-relaxed">
                <p className="mb-4">Welcome to the {tabs.find(t => t.id === activeTab)?.label} section.</p>
                <p>We are currently updating this area. Check back soon for more details about our {tabs.find(t => t.id === activeTab)?.label.toLowerCase()} policies and features.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </main>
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
