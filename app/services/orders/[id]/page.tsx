import { Suspense } from "react";
import OrderView from "./OrderView";

export const metadata = { title: "Order | GRID Services" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <Suspense fallback={<div className="min-h-screen bg-gray-50 dark:bg-zinc-950" />}>
      <OrderView id={id} />
    </Suspense>
  );
}
