import { Suspense } from "react";
import ServicesHub from "./ServicesHub";

export const metadata = { title: "Services | GRID", description: "Hire session musicians, sound engineers and DJs. Secure payment held until you're happy." };

export default function Page() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-gray-50 dark:bg-zinc-950" />}>
      <ServicesHub />
    </Suspense>
  );
}
