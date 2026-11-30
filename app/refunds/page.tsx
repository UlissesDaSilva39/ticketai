import { permanentRedirect } from "next/navigation";

// The ticket refund rules now live in the full Refund Policy (old links keep working).
export default function RefundsPage() {
  permanentRedirect("/refund-policy#tickets");
}
