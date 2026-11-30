import { Suspense } from "react";
import { FAQ } from "@/lib/faq";
import FaqView from "./FaqView";

export const metadata = { title: "Help & FAQ | GRID", description: "How GRID works: payments, fees, hiring musicians, engineers and DJs, bookings, getting paid, safety and more." };

// Structured data so search engines can show answers (data only, nothing runs).
const jsonLd = JSON.stringify({
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: FAQ.flatMap((s) => s.items.map((i) => ({ "@type": "Question", name: i.q, acceptedAnswer: { "@type": "Answer", text: i.a.join(" ") } }))),
}).replace(/</g, "\\u003c");

export default function FaqPage() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />
      <Suspense fallback={<div className="min-h-screen bg-gray-50 dark:bg-zinc-950" />}>
        <FaqView />
      </Suspense>
    </>
  );
}
