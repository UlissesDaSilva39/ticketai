import type { Metadata } from "next";
import ForYouPanel from "@/components/messages/ForYouPanel";
import PromoPost from "@/components/messages/PromoPost";
import GridMix from "@/components/messages/GridMix";
import GrowRail from "@/components/messages/GrowRail";

// Right-hand panel when no conversation is open (the list comes from layout.tsx).
export const metadata: Metadata = { title: "Messages" };

export default function MessagesIndexPage() {
  return (
    <div className="flex flex-1 min-w-0 overflow-y-auto">
      <div className="flex flex-1 min-w-0 flex-col items-center p-4 sm:p-6 text-center">
        <h2 className="sr-only">Your messages</h2>
        <div className="w-full max-w-2xl space-y-4">
          <PromoPost />
          <GridMix />
        </div>
        <ForYouPanel />
        <GrowRail className="mt-6 w-full max-w-2xl xl:hidden" />
      </div>
      <GrowRail className="hidden xl:block w-60 shrink-0 border-l border-gray-100 dark:border-zinc-800 p-4" />
    </div>
  );
}
