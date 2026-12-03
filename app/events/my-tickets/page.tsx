import { redirect } from "next/navigation";

// Tickets used to be read from this browser only; they now come from the
// database on the real My tickets page.
export const dynamic = "force-dynamic";

export default function Page() {
  redirect("/my-tickets");
}
