import { redirect } from "next/navigation";

// "Pitch your track": easy address for the page where artists send demos to
// labels, curators, promoters and A&R (it lives at /submit).
export default function PitchPage() {
  redirect("/submit");
}
