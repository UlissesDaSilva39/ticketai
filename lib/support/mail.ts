// Server-only: support emails through Resend. Needs RESEND_API_KEY (and
// ideally RESEND_FROM on a verified domain). SUPPORT_INBOX (or CONTACT_INBOX)
// is where the GRID team gets new requests and bookings.
import { Resend } from "resend";

export const supportInbox = () => process.env.SUPPORT_INBOX || process.env.CONTACT_INBOX || "";
export const supportFrom = () => process.env.RESEND_FROM || "GRID Support <onboarding@resend.dev>";
/** Address shown as the organiser in calendar invites. */
export const organiserEmail = () => supportInbox() || "support@grid.local";

export async function sendSupportMail(o: { to: string; subject: string; text: string; replyTo?: string; ics?: string }) {
  if (!process.env.RESEND_API_KEY || !o.to) return false;
  try {
    const { error } = await new Resend(process.env.RESEND_API_KEY).emails.send({
      from: supportFrom(),
      to: o.to,
      replyTo: o.replyTo,
      subject: o.subject.slice(0, 150),
      text: o.text,
      attachments: o.ics ? [{ filename: "grid-call.ics", content: Buffer.from(o.ics), contentType: "text/calendar; charset=utf-8; method=REQUEST" }] : undefined,
    });
    if (error) throw new Error(error.message);
    return true;
  } catch (e) {
    console.error("[support] email failed:", e instanceof Error ? e.message : e);
    return false;
  }
}
