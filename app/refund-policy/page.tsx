import Link from "next/link";
import LegalDoc, { COMPANY } from "@/components/legal/LegalDoc";

export const metadata = { title: "Refund Policy | GRID", description: "When and how you can get a refund on GRID." };

export default function RefundPolicyPage() {
  return (
    <LegalDoc
      title="Refund Policy"
      current="/refund-policy"
      intro={`This policy explains when you can get your money back for things you buy on GRID, run by ${COMPANY}. It's part of our Terms of Service and doesn't affect your statutory rights under the Consumer Rights Act 2015, the Consumer Contracts Regulations 2013 or other UK law.`}
      sections={[
        {
          id: "summary",
          title: "At a glance",
          body: (
            <table>
              <thead>
                <tr><th>What you bought</th><th>Can I get a refund?</th></tr>
              </thead>
              <tbody>
                <tr><td>Pro / Premium plan</td><td>Cancel any time; you keep access until the period ends. Charged by mistake or within 14 days of a new paid plan without using it: full refund.</td></tr>
                <tr><td>Event tickets</td><td>Full refund (including fees) if the event is cancelled, moved and you can&apos;t go, or materially changed.</td></tr>
                <tr><td>Marketplace digital items (beats, sample packs)</td><td>Refund if faulty, not as described or not delivered. Not once downloaded if you just changed your mind.</td></tr>
                <tr><td>Marketplace gear (instruments, equipment)</td><td>Payment held until you have it. Refund if it never arrives, isn&apos;t sent within 7 days, or isn&apos;t as described. Shops: 14 days to cancel.</td></tr>
                <tr><td>Marketplace merch</td><td>14 days to cancel after delivery (unused, in original condition), plus refunds if faulty.</td></tr>
                <tr><td>Marketplace services</td><td>Refund if the service isn&apos;t provided as agreed.</td></tr>
                <tr><td>GRID Services (musicians, engineers, DJs)</td><td>Payment is held until you approve. Problem? Report it before release for a refund decision. On-site bookings follow the seller&apos;s cancellation policy.</td></tr>
                <tr><td>Music licences</td><td>Refund if files aren&apos;t delivered or the track isn&apos;t as described. Otherwise final once the licence is issued.</td></tr>
                <tr><td>GRID coins</td><td>Unused packs: refund within 14 days. Coins spent on gifts or tips: no refund.</td></tr>
                <tr><td>Backstage memberships</td><td>Cancel any time; you keep access until the month ends.</td></tr>
                <tr><td>Demo submissions &amp; priority messages</td><td><strong>Automatic full refund</strong> if there&apos;s no reply within 7 days.</td></tr>
                <tr><td>Boosts</td><td>No refund once the boost has started, unless it didn&apos;t run.</td></tr>
                <tr><td>Ads</td><td><strong>Automatic full refund</strong> if we don&apos;t approve your ad.</td></tr>
              </tbody>
            </table>
          ),
        },
        {
          id: "subscriptions",
          title: "Pro and Premium plans",
          body: (
            <>
              <p>Cancel any time in <Link href="/pro">Pricing → Manage subscription</Link>. You keep your plan until the end of the period you&apos;ve paid for and won&apos;t be charged again. We don&apos;t give partial refunds for unused time, except where the law requires it.</p>
              <p>If you start a paid plan (monthly or yearly) and cancel within 14 days without having used its paid features, we&apos;ll refund you in full. A free trial isn&apos;t charged; cancel before it ends to avoid the first payment.</p>
            </>
          ),
        },
        {
          id: "tickets",
          title: "Event tickets",
          body: (
            <>
              <p>The event organiser is responsible for the event; GRID processes refunds for them.</p>
              <ul>
                <li><strong>Cancelled events:</strong> full refund of the ticket price and all fees, processed automatically within 14 days.</li>
                <li><strong>Postponed events:</strong> your ticket is valid for the new date. If you can&apos;t go, ask for a refund within 14 days of the new date being announced.</li>
                <li><strong>Materially changed events</strong> (for example the headline act is replaced): full refund on request.</li>
                <li><strong>Charged twice or fraudulent payment:</strong> full refund.</li>
              </ul>
              <p>Tickets aren&apos;t refundable if you change your mind, can&apos;t attend for personal reasons, arrive late, or are removed for breaking venue rules. You may be able to resell your ticket on GRID instead. When an event goes ahead, the booking fee isn&apos;t refunded.</p>
            </>
          ),
        },
        {
          id: "marketplace",
          title: "Marketplace (beats, sample packs, merch, services)",
          body: (
            <>
              <p>Items are sold by GRID members; GRID handles the payment. If something&apos;s wrong, contact the seller first through Messaging. If you can&apos;t sort it out within 7 days, contact us and we&apos;ll step in.</p>
              <ul>
                <li><strong>Digital items:</strong> by downloading, you agree the item is supplied immediately, so the 14-day cancellation right ends. You&apos;re still entitled to a refund if the file is faulty, corrupt, materially different from the description or never delivered.</li>
                <li><strong>Merch:</strong> you can cancel within 14 days of receiving it. Return it unused and in its original condition within a further 14 days; we refund the item price and standard delivery. Return postage is paid by you unless the item is faulty or wrong.</li>
                <li><strong>Services</strong> (mixing, mastering, features and so on): refund if the service isn&apos;t provided as agreed. Partly completed work may be refunded in part.</li>
              </ul>
              <p>If a refund is given, the GRID fee is refunded too. Sellers&apos; earnings for refunded orders are taken back from their balance.</p>
            </>
          ),
        },
        {
          id: "gear",
          title: "Marketplace gear (instruments and equipment)",
          body: (
            <>
              <p>GRID holds your payment and only releases it to the seller when you confirm you have the gear, or automatically 10 days after it was sent with tracking (3 days after collection) if you don&apos;t report a problem. Check it as soon as it arrives.</p>
              <ul>
                <li><strong>Not sent within 7 days:</strong> cancel from My gear orders for a full refund, automatically.</li>
                <li><strong>Never arrived, damaged, or not as described:</strong> choose &ldquo;Report a problem&rdquo; before the payment is released. The payment stays on hold while GRID reviews it, and we may ask you to return the item before refunding.</li>
                <li><strong>Bought from a shop</strong> (marked &ldquo;Shop&rdquo;): you can also cancel within at least 14 days of receiving it, for any reason, under the Consumer Contracts Regulations; the shop&apos;s listing says how to return it.</li>
                <li><strong>Bought from a private seller:</strong> the gear must be as described; there&apos;s no right to return it just because you changed your mind, unless the seller offers returns.</li>
              </ul>
            </>
          ),
        },
        {
          id: "services",
          title: "GRID Services (session musicians, sound engineers and DJs)",
          body: (
            <>
              <p>Your payment is <strong>held by GRID</strong> and only released to the seller when you approve the work, or automatically 3 days after delivery (or the event) if you don&apos;t report a problem.</p>
              <ul>
                <li><strong>The seller declines or can&apos;t do the job:</strong> full refund, automatically.</li>
                <li><strong>Remote jobs (mixing, mastering, recording):</strong> use your revisions first. If the work still isn&apos;t as described, choose &ldquo;Report a problem&rdquo; before the payment is released and we&apos;ll decide on a full, partial or no refund based on the order timeline.</li>
                <li><strong>On-site bookings (DJs, live sound, gigs):</strong> if you cancel, the seller&apos;s policy on the listing applies. Flexible: full refund 7+ days before, then 50%. Moderate: full refund 14+ days before, 50% 7+ days before, then none. Strict: 50% refund 30+ days before, then none. If the seller doesn&apos;t turn up, report it and you&apos;ll get a full refund.</li>
                <li>The 5% service fee is refunded in the same proportion as the service.</li>
              </ul>
            </>
          ),
        },
        {
          id: "licences",
          title: "Music licences",
          body: (
            <p>A licence is issued and the files are made available as soon as you pay, so it&apos;s final once delivered. You&apos;ll get a full refund (including the GRID fee), and the licence is cancelled, if the files aren&apos;t delivered, are faulty, or the track is materially different from its listing, or if the licensor didn&apos;t have the rights to grant it. Ask within 30 days of the purchase.</p>
          ),
        },
        {
          id: "coins",
          title: "GRID coins, gifts and tips",
          body: (
            <p>If you haven&apos;t used any coins from a pack, you can ask for a refund of that pack within 14 days of buying it. Coins spent on gifts or tips can&apos;t be refunded, because they&apos;ve already been passed to the creator. Coins have no cash value and can&apos;t be withdrawn or transferred.</p>
          ),
        },
        {
          id: "backstage",
          title: "Backstage memberships",
          body: (
            <p>Cancel any time through Manage subscription; you keep access until the end of the month you&apos;ve paid for. We don&apos;t give partial refunds for the rest of a month, but if you were charged by mistake or the artist closes their Backstage straight after you pay, contact us for a full refund.</p>
          ),
        },
        {
          id: "submissions",
          title: "Demo submissions and priority messages",
          body: (
            <p>If the reviewer doesn&apos;t reply within 7 days, you&apos;re <strong>refunded in full automatically</strong>; you don&apos;t need to ask. Once they&apos;ve replied with their verdict and feedback the fee isn&apos;t refundable, even if you don&apos;t agree with the feedback. Report replies that are abusive or clearly low-effort and we&apos;ll review them.</p>
          ),
        },
        {
          id: "boosts-ads",
          title: "Boosts and ads",
          body: (
            <>
              <p><strong>Boosts</strong> start as soon as you pay, so they can&apos;t be refunded once running. If a boost didn&apos;t run (for example the item was removed before it started), we&apos;ll refund it.</p>
              <p><strong>Ads</strong> are reviewed before they go live. If we can&apos;t approve your ad, you&apos;re <strong>refunded in full automatically</strong>. Once an ad is running it isn&apos;t refundable, but we&apos;ll refund unused days if we have to stop it for a reason that isn&apos;t your fault.</p>
            </>
          ),
        },
        {
          id: "how",
          title: "How to ask for a refund",
          body: (
            <>
              <p>Use the <Link href="/contact">Contact page</Link> and choose &ldquo;Payments, payouts or refunds&rdquo;. Include the email on your account, what you bought, the date, and why you&apos;re asking. We reply within 2 working days and decide within 14 days.</p>
              <p>Approved refunds go back to the original payment method through Stripe. They usually appear within 5 to 10 working days, depending on your bank.</p>
            </>
          ),
        },
        {
          id: "chargebacks",
          title: "Chargebacks",
          body: (
            <p>Please contact us before disputing a payment with your bank; we can usually sort it out faster. If a chargeback is raised, we may pause the account while we investigate, and any earnings linked to the disputed payment are taken back from the seller&apos;s balance.</p>
          ),
        },
      ]}
    />
  );
}
