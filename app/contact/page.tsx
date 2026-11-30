import Link from "next/link";
import { Clock, Megaphone, ShieldCheck } from "lucide-react";
import ContactForm from "./ContactForm";

export const metadata = { title: "Contact | GRID", description: "Send a message to the GRID team." };

export default function ContactPage() {
  return (
    <main className="bg-gray-50 dark:bg-zinc-950 min-h-screen">
      <div className="mx-auto max-w-5xl px-4 py-12 sm:py-20 grid gap-8 lg:grid-cols-[1fr_320px]">
        <section>
          <p className="text-xs font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">Contact</p>
          <h1 className="text-3xl sm:text-4xl font-bold mt-1 text-gray-900 dark:text-white">Send a message to GRID</h1>
          <p className="text-gray-600 dark:text-gray-400 mt-2 mb-8">Questions, feedback, partnerships or a problem to report. A real person reads every message.</p>
          <ContactForm />
        </section>
        <aside className="space-y-4 lg:pt-24">
          {[
            [Clock, "We reply within 2 working days", "Urgent safety issues are looked at first."],
            [ShieldCheck, "Reporting abuse or a scam?", "Choose “Report abuse or a safety issue” and include links to the profile or post."],
            [Megaphone, "Want to advertise?", "Launch an ad yourself in minutes."],
          ].map(([Icon, t, d], i) => {
            const I = Icon as typeof Clock;
            return (
              <div key={i} className="bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 p-5">
                <span className="w-9 h-9 rounded-xl bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-400 grid place-items-center" aria-hidden="true"><I className="w-4 h-4" /></span>
                <p className="font-bold text-gray-900 dark:text-white mt-3">{t as string}</p>
                <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">{d as string}</p>
                {i === 2 && <Link href="/advertise" className="inline-block mt-2 text-sm font-bold text-emerald-700 dark:text-emerald-400 hover:underline">Advertise on GRID →</Link>}
              </div>
            );
          })}
          <p className="text-sm text-gray-500 px-1">
            Members: Remi, the guide in the corner after you <Link href="/login" className="underline">log in</Link>, answers most questions instantly.
          </p>
        </aside>
      </div>
    </main>
  );
}
