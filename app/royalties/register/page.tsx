import { redirect } from "next/navigation";

// Replaced by the Royalties tracker (import is on the main page).
export default function OldRoyaltiesPage() {
  redirect("/royalties#import");
}
