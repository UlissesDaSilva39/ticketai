import { Suspense } from "react";
import GroupsHub from "./GroupsHub";

export const metadata = {
  title: "Groups | GRID",
  description: "Join music communities on GRID: producers, vocalists, DJs, session musicians, engineers and industry pros. Get feedback, find collaborators and paid work.",
};

export default function Page() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-gray-50 dark:bg-zinc-950" />}>
      <GroupsHub />
    </Suspense>
  );
}
