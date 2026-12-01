import { Suspense } from "react";
import CreateGroupForm from "./CreateGroupForm";

export const metadata = {
  title: "Create a group | GRID",
  description: "Start a music community on GRID: producers, vocalists, DJs, musicians, engineers or your local scene.",
};

export default function Page() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-gray-50 dark:bg-zinc-950" />}>
      <CreateGroupForm />
    </Suspense>
  );
}
