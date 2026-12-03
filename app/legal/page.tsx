import { redirect } from "next/navigation";

// This page used to show made-up sample data (people, money and bookings that
// weren't real). Showing invented data to real members is misleading, so it now
// opens the real feature that does the same job: the current Terms of Service, which link to every GRID policy.
export const dynamic = "force-dynamic";

export default function Page() {
  redirect("/terms");
}
