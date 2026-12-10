// Server-only: short plain emails for plan, billing and backup updates (Resend).
import { Resend } from "resend";
import { createAdminClient } from "@/lib/supabase/admin";

export const siteUrl = () => (process.env.NEXT_PUBLIC_ROOT_URL || process.env.NEXT_PUBLIC_SITE_URL || "https://GRID.org.uk").replace(/\/$/, "");
const from = () => process.env.RESEND_FROM || "GRID <onboarding@resend.dev>";

/** The member's sign-in email (null when unknown). */
export async function emailOf(userId: string): Promise<string | null> {
  try {
    const { data } = await createAdminClient().auth.admin.getUserById(userId);
    return data?.user?.email ?? null;
  } catch {
    return null;
  }
}

/** Sends a plain-text email to a member. Returns false (never throws) when email isn't set up or fails. */
export async function emailMember(userId: string, subject: string, text: string) {
  if (!process.env.RESEND_API_KEY) return false;
  const to = await emailOf(userId);
  if (!to) return false;
  try {
    const { error } = await new Resend(process.env.RESEND_API_KEY).emails.send({ from: from(), to, subject: subject.slice(0, 150), text });
    if (error) throw new Error(error.message);
    return true;
  } catch (e) {
    console.error("[trust] email failed:", e instanceof Error ? e.message : e);
    return false;
  }
}
