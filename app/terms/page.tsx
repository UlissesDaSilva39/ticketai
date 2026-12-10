import Link from "next/link";
import LegalDoc, { COMPANY } from "@/components/legal/LegalDoc";

export const metadata = { title: "Terms of Service | GRID", description: "The rules for using GRID, the music industry network." };

export default function TermsPage() {
  return (
    <LegalDoc
      title="Terms of Service"
      current="/terms"
      intro={`These terms are an agreement between you and ${COMPANY} ("GRID", "we", "us"), a company registered in England and Wales. They apply whenever you use the GRID website and services. By creating an account or using GRID you agree to them, together with our Privacy Policy and Cookie Policy. If you don't agree, please don't use GRID.`}
      sections={[
        {
          id: "who",
          title: "Who can use GRID",
          body: (
            <>
              <p>You must be at least 18 years old to create an account, or 13 with the permission of a parent or guardian, who is then responsible for your use. Paid features, selling, payouts, Backstage memberships and licensing require you to be 18 or over.</p>
              <p>You must give accurate information, keep your password private and tell us straight away if you think your account has been used by someone else. You are responsible for what happens on your account.</p>
              <p>If you use GRID for a business (for example a venue, label or promoter), you confirm you are allowed to act for that business.</p>
            </>
          ),
        },
        {
          id: "content",
          title: "Your content",
          body: (
            <>
              <p>You keep ownership of everything you post: music, posts, articles, images, videos and messages (&ldquo;your content&rdquo;). You give GRID a worldwide, non-exclusive, royalty-free licence to host, store, copy, display and share your content only as needed to run, promote and improve GRID. This licence ends when you delete the content or your account, except where others have already shared it or we must keep it by law.</p>
              <p>You confirm you own your content or have every right needed to post it, including the rights of co-writers, producers, performers, labels and publishers, and that it doesn&apos;t break anyone&apos;s rights or the law.</p>
            </>
          ),
        },
        {
          id: "rules",
          title: "Community rules",
          body: (
            <>
              <p>Don&apos;t use GRID to:</p>
              <ul>
                <li>upload music or other content you don&apos;t have the rights to;</li>
                <li>harass, threaten, bully or discriminate against anyone, or post hateful, violent, sexual or illegal content;</li>
                <li>impersonate a person, artist, label or company, or create fake profiles, reviews, streams, followers or engagement;</li>
                <li>scam people, take payments outside GRID to avoid fees or protections, or sell anything illegal or counterfeit;</li>
                <li>send spam, or collect other members&apos; data without permission;</li>
                <li>hack, overload, scrape or interfere with GRID, or get around any security or limit.</li>
              </ul>
              <p>Report anything that breaks these rules through the <Link href="/contact">Contact page</Link>.</p>
            </>
          ),
        },
        {
          id: "payments",
          title: "Payments, fees and payouts",
          body: (
            <>
              <p>Payments on GRID are processed by Stripe. GRID never sees or stores your full card details. Prices are shown in pounds sterling (GBP) and include VAT where it applies. The fee for each service is shown before you pay. Current fees include:</p>
              <ul>
                <li><strong>Pro and Premium plans:</strong> billed monthly or yearly until you cancel. A free trial may apply the first time. We remind you 7 days before each renewal (3 days before a free trial ends). Turn off renewal any time with one click (&ldquo;Don&apos;t renew&rdquo; on the Pro page); your plan stays on until the end of the period you&apos;ve paid for. Yearly plans: cancel within 14 days of being charged and we refund that payment in full.</li>
                <li><strong>Marketplace and Licensing:</strong> a GRID fee of 10% (5% for Premium sellers), included in the price the buyer sees.</li>
                <li><strong>Marketplace gear</strong> (instruments and equipment): the buyer pays the listed price plus any delivery; the seller pays GRID 6% of the item price (3% for Premium sellers), taken from the sale.</li>
                <li><strong>Tickets:</strong> a 5% booking fee, included in every ticket price we show.</li>
                <li><strong>GRID LIVE gifts and tips:</strong> bought with GRID coins. Creators receive 70% of the value; GRID keeps the rest.</li>
                <li><strong>Backstage memberships:</strong> artists receive 90% of each monthly payment.</li>
                <li><strong>Paid demos and priority messages:</strong> the reviewer receives 50% when they reply. If they don&apos;t reply within 7 days you are refunded in full.</li>
                <li><strong>Boosts and ads:</strong> one-off payments for the period shown. Ads are reviewed before they run; if we can&apos;t approve one, you get a full refund.</li>
              </ul>
              <p><strong>Earnings and payouts:</strong> money you earn is held in your GRID balance for 7 days to cover refunds and chargebacks, then you can withdraw it (minimum shown on your Earnings page). Payouts are made by Stripe to the bank account you connect, or by bank transfer. You are responsible for your own taxes. We may hold or reverse earnings linked to fraud, chargebacks, refunds or breaches of these terms.</p>
            </>
          ),
        },
        {
          id: "changes",
          title: "Changes to prices and fees",
          body: (
            <>
              <p>If we change the price of Pro or Premium, or a selling fee, we tell everyone it affects at least 30 days before the change starts: in the app, by email, and on the Pro, Earnings and Seller pages.</p>
              <p>If you were already a member before a change starts, you keep your current price or fee for 12 months after the start date. Your plan card on the Pro page shows the date your price is locked until.</p>
            </>
          ),
        },
        {
          id: "coins",
          title: "GRID coins",
          body: (
            <p>GRID coins can only be used to send gifts and tips on GRID. They have no cash value, can&apos;t be exchanged, transferred or withdrawn, and don&apos;t expire while your account is open. Coins are non-refundable once used. Unused coins can be refunded within 14 days of purchase if you haven&apos;t used any of that pack, unless the law gives you more rights.</p>
          ),
        },
        {
          id: "refunds",
          title: "Cancellations and refunds",
          body: (
            <>
              <p>If you&apos;re a consumer in the UK you normally have 14 days to cancel a purchase of a service. By asking us to start a digital service straight away (for example a boost, a coin pack you then use, or a download), you agree that you lose that right once the service has been provided. This doesn&apos;t affect your statutory rights if something is faulty or not as described.</p>
              <p>Purchases between members (beats, merch, licences, tickets) are also covered by the seller&apos;s own terms and the <Link href="/refund-policy">refund policy</Link>. Licences are governed by the licence agreement you accept at checkout.</p>
            </>
          ),
        },
        {
          id: "sellers",
          title: "Selling and licensing on GRID",
          body: (
            <>
            <p>When you sell or license on GRID, you are the seller and are responsible for what you sell: describing it accurately, having the rights to it, delivering it, and following consumer law. GRID provides the platform and payment process and is not a party to the sale, except to collect payment and pay you. Licence deals use GRID&apos;s standard licence agreement, which both sides accept at checkout.</p>
            <p><strong>Gear.</strong> You must own the gear, describe its condition honestly and show photos of the actual item; stolen, counterfeit or unsafe items are not allowed. Tell buyers whether you sell as a private person or as a business: businesses must give consumers at least 14 days to cancel after delivery and follow consumer law in full, and pretending to be a private seller is an offence. GRID holds the buyer&apos;s payment and releases it to you when the buyer confirms they have the gear, or automatically 10 days after you mark it sent with tracking (3 days after collection) if no problem is reported. If you don&apos;t send it within 7 days the buyer can cancel for a full refund. If a problem is reported, the payment stays on hold while GRID reviews it, and GRID may refund the buyer or release the payment.</p>
            </>
          ),
        },
        {
          id: "services",
          title: "GRID Services (musicians, engineers and DJs)",
          body: (
            <>
              <p>Sellers on GRID Services are independent; the contract for the work is between the buyer and the seller. GRID provides the platform, holds the payment and helps if something goes wrong.</p>
              <ul>
                <li><strong>Held payments:</strong> buyers pay up front. GRID holds the money and releases the seller&apos;s share when the buyer approves the work or, if no problem is reported, 3 days after delivery or the event.</li>
                <li><strong>Fees:</strong> a 5% service fee is included in the price buyers see; sellers pay GRID 10% (5% for Premium members).</li>
                <li><strong>On-site bookings:</strong> bookings more than 7 days away take a 30% deposit, with the balance due 7 days before the event. The seller can decline within 48 hours for a full refund. If the buyer cancels, the seller&apos;s cancellation policy shown on the listing applies.</li>
                <li><strong>Problems:</strong> either side can report a problem before the payment is released. The payment is frozen while GRID reviews the timeline, and GRID&apos;s decision (refund, release or a split) is final on the platform. This doesn&apos;t affect your legal rights.</li>
                <li><strong>Stay on GRID:</strong> don&apos;t ask for or make payments outside GRID for work found here. Contact details are hidden until an order is booked.</li>
              </ul>
            </>
          ),
        },
        {
          id: "copyright",
          title: "Copyright complaints",
          body: (
            <p>If you believe something on GRID infringes your copyright, send us a notice through the <Link href="/contact">Contact page</Link> (topic: &ldquo;Copyright, privacy or legal request&rdquo;) with: your contact details, what the work is, where it appears on GRID (links), and a statement that you are the owner or authorised to act for them and that the information is accurate. We remove infringing content promptly and suspend repeat infringers.</p>
          ),
        },
        {
          id: "suspension",
          title: "Suspending or closing accounts",
          body: (
            <p>You can delete your account at any time in <Link href="/settings/privacy">Settings → Privacy</Link>, or by asking us through the <Link href="/contact">Contact page</Link>. We may remove content, limit features, or suspend or close accounts that break these terms or the law, put others at risk, or expose GRID to legal claims. Where reasonable we&apos;ll tell you why and give you a chance to respond. Money owed to you that isn&apos;t linked to a breach will still be paid.</p>
          ),
        },
        {
          id: "liability",
          title: "Our responsibility to you",
          body: (
            <>
              <p>We work hard to keep GRID running and secure, but we provide it &ldquo;as is&rdquo; and can&apos;t promise it will always be available or error-free. We are not responsible for content posted by members, or for deals, bookings or collaborations between members, though we will help with disputes where we can.</p>
              <p>Nothing in these terms limits our liability for death or personal injury caused by our negligence, for fraud, or for anything else that can&apos;t be limited by law. Otherwise, we are not liable for losses that weren&apos;t foreseeable, or for business losses such as lost profits or opportunities. Our total liability to you is limited to the greater of £100 or the amount you paid GRID in the 12 months before the claim.</p>
            </>
          ),
        },
        {
          id: "changes",
          title: "Changes to these terms",
          body: (
            <p>We may update these terms to reflect changes to GRID or the law. If a change matters, we&apos;ll tell you in advance (for example by email or a notice on GRID). If you keep using GRID after the change takes effect, you accept the new terms. If you don&apos;t agree, you can close your account.</p>
          ),
        },
        {
          id: "law",
          title: "Law and disputes",
          body: (
            <p>These terms are governed by the law of England and Wales. Please contact us first so we can try to resolve any problem. If you&apos;re a consumer, you may bring a claim in the courts of England and Wales, or of the part of the UK where you live.</p>
          ),
        },
      ]}
    />
  );
}
