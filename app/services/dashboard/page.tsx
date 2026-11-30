import { Suspense } from "react";
import Dashboard from "./Dashboard";

export const metadata = { title: "Seller dashboard | GRID Services" };

export default function Page() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-gray-50 dark:bg-zinc-950" />}>
      <Dashboard />
    </Suspense>
  );
}
