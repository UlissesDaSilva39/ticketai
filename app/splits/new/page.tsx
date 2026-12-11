import { redirect } from "next/navigation";

// The old form saved nowhere reliable. Split sheets are now made on /splits (backed by the Writers Room).
export default function NewSplitPage() {
  redirect("/splits?new=1");
}
