import { redirect } from "next/navigation";

// This page used to show made-up sample data (people, money and bookings that
// weren't real). Showing invented data to real members is misleading, so it now
// opens the real feature that does the same job: book real artists, DJs and musicians, with payments held until the work is done.
export const dynamic = "force-dynamic";

export default function Page() {
  redirect("/services");
}
