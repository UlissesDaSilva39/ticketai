import Link from "next/link";
import LegalDoc, { COMPANY } from "@/components/legal/LegalDoc";

export const metadata = { title: "Privacy Policy | GRID", description: "How GRID collects, uses and protects your personal data." };

export default function PrivacyPage() {
  return (
    <LegalDoc
      title="Privacy Policy"
      current="/privacy"
      intro={`This policy explains what personal data ${COMPANY} ("GRID", "we") collects when you use GRID, why, who we share it with and the rights you have under UK data protection law (UK GDPR and the Data Protection Act 2018). GRID is the controller of your personal data.`}
      sections={[
        {
          id: "collect",
          title: "What we collect",
          body: (
            <ul>
              <li><strong>Account details:</strong> name, email, password (stored encrypted by our login provider), username, role, city and, if you sign in with Google, your Google name, email and profile picture.</li>
              <li><strong>Profile and content:</strong> photo, bio, genres, links, posts, music, articles, messages, comments, lives, reviews and anything else you choose to share.</li>
              <li><strong>Payments and earnings:</strong> what you buy and sell, amounts, subscription status and payout records. Card and bank details are handled by Stripe; we only see limited details such as the last four digits.</li>
              <li><strong>Usage and device data:</strong> pages and features you use, approximate location from your IP address, browser and device type, and security logs.</li>
              <li><strong>Messages to us:</strong> what you send through the Contact page or by email, questions you ask Remi (our support assistant), requests you pass to the team, and calls you book with us.</li>
            </ul>
          ),
        },
        {
          id: "use",
          title: "How we use it, and our legal reasons",
          body: (
            <table>
              <thead>
                <tr><th>Purpose</th><th>Legal basis</th></tr>
              </thead>
              <tbody>
                <tr><td>Create and run your account, show your profile and content, connect you with other members, process payments and payouts</td><td>Contract</td></tr>
                <tr><td>Keep GRID secure, prevent fraud, spam and abuse, enforce our terms</td><td>Legitimate interests</td></tr>
                <tr><td>Recommend people, opportunities and content; improve GRID</td><td>Legitimate interests</td></tr>
                <tr><td>Service emails (receipts, security, replies, notifications you can turn off)</td><td>Contract / legitimate interests</td></tr>
                <tr><td>Marketing emails about GRID news and offers</td><td>Consent (you can withdraw it any time)</td></tr>
                <tr><td>Third-party players that set cookies</td><td>Consent (see the <Link href="/cookies">Cookie Policy</Link>)</td></tr>
                <tr><td>Accounting, tax and legal duties</td><td>Legal obligation</td></tr>
              </tbody>
            </table>
          ),
        },
        {
          id: "public",
          title: "What other people can see",
          body: (
            <p>Your public profile, posts, lives, listings and anything you publish can be seen by other members and, for shared links such as articles, events and profiles, by visitors without an account. Private messages are only visible to the people in the conversation. To make your profile private or close your account, ask us through the <Link href="/contact">Contact page</Link>.</p>
          ),
        },
        {
          id: "share",
          title: "Who we share it with",
          body: (
            <>
              <p>We never sell your personal data. We share it only with service providers who help run GRID, under contracts that protect it:</p>
              <ul>
                <li><strong>Supabase</strong>: database, login and file storage;</li>
                <li><strong>Vercel</strong>: website hosting;</li>
                <li><strong>Stripe</strong>: payments, subscriptions and payouts (Stripe is also a controller for some payment data under its own privacy policy);</li>
                <li><strong>Resend</strong>: sending emails;</li>
                <li><strong>Anthropic</strong>: the AI (Claude) that powers Remi&apos;s support answers and summarises requests for our team (see <a href="#support">Support assistant</a>);</li>
                <li><strong>Google</strong>: only if you choose Sign in with Google.</li>
              </ul>
              <p>We also share data with other members when you buy, sell, book or license (for example a buyer&apos;s name on a licence), and with authorities when the law requires it or to protect people&apos;s safety.</p>
            </>
          ),
        },
        {
          id: "support",
          title: "Support assistant",
          body: (
            <>
              <p>Remi, the help button on GRID, can answer questions using an AI model (Claude, made by Anthropic). When you type a question, the text of your chat is sent to Anthropic to write an answer from GRID&apos;s help pages and policies. Remi can&apos;t see your account, orders or messages, and it doesn&apos;t make decisions about you: refunds, disputes and account matters are always handled by a person.</p>
              <p>Chats with Remi aren&apos;t stored by GRID unless you choose &ldquo;Talk to a person&rdquo;. Then we keep your name, email, question and the chat so far, plus a short AI summary that helps us reply. If you book a call we keep your name, email, topic and the time. We use these only to help you (legitimate interests), keep them for up to 2 years, and you can ask us to delete them sooner. Anthropic processes this data for us under a contract and doesn&apos;t use it to train its models. Please don&apos;t share passwords or card details in the chat.</p>
            </>
          ),
        },
        {
          id: "assistants",
          title: "AI assistants",
          body: (
            <p>When you ask one of GRID&apos;s AI assistants (Career, Booking or Marketing) for a draft, we send what you typed and the public parts of your profile (name, headline, bio, genre, city, roles, links and upcoming events) to Anthropic, who process it for us under a contract and don&apos;t use it to train their models. We keep your requests and drafts, and a note of what you chose to do with them (for example &ldquo;posted&rdquo;), for up to 2 years so you can see your history and we can count your daily allowance. The assistants never post, message anyone or spend money on their own: you always confirm first (legitimate interests: providing the feature you asked for).</p>
          ),
        },
        {
          id: "business",
          title: "GRID Business",
          body: (
            <p>If you use GRID Business, your organisation&apos;s team can add contacts (for example venue bookers, promoters or press), a history of calls, emails and meetings, tasks, calendar bookings and contracts. Every saved version of a contract is kept so the team can see what changed. For those contacts the organisation decides what to store and why, and GRID keeps the information on its behalf and only for that organisation&apos;s team. Every team change is kept in a permanent activity log. If you&apos;re listed as a contact by an organisation and want your details removed, contact that organisation or <Link href="/contact">contact us</Link>.</p>
          ),
        },
        {
          id: "link",
          title: "GRID Link pages",
          body: (
            <>
              <p>When you visit a member&apos;s GRID Link page, we count the visit and which links you click so the member can see how their page is doing. We store the website you came from (for example instagram.com) and a daily one-way code made from your connection, never your IP address, and members only see totals. Link previews and the page owner&apos;s own visits aren&apos;t counted.</p>
              <p>If you join a member&apos;s list (&ldquo;Get new music first&rdquo;), we keep your email so that member and GRID can tell you about their music and shows, based on your consent. Premium members can download their list and must only use it for that purpose. Ask the member or us to remove you at any time. If a member turns on &ldquo;Ask my AI&rdquo;, your question is sent to Anthropic to write an answer from that member&apos;s page; we don&apos;t keep it.</p>
            </>
          ),
        },
        {
          id: "insights",
          title: "Insights",
          body: (
            <p>If you add your YouTube channel or Spotify artist link to your profile, Insights looks up that channel&apos;s public numbers (subscribers, followers, views) once a day and saves a daily copy so you can see growth. GRID uses YouTube API Services for this, so the <a href="https://www.youtube.com/t/terms" target="_blank" rel="noopener noreferrer">YouTube Terms of Service</a> and <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer">Google Privacy Policy</a> also apply; Spotify numbers come from the Spotify Web API. We only read public channel data, never your accounts. Remove the link from your profile to stop it, and ask us to delete the saved copies. If you ask for an AI report, your Insights numbers are sent to Anthropic to write it.</p>
          ),
        },
        {
          id: "juke",
          title: "JUKE recommendations",
          body: (
            <p>JUKE suggests events, people and marketplace items using only information already on GRID: the genres on your profile and the ones you pick in JUKE, your city, who you follow, which events people you follow are going to, and the feedback you give (&ldquo;more like this&rdquo;, &ldquo;not for me&rdquo;, &ldquo;hide&rdquo;). Every suggestion shows why you&apos;re seeing it. We don&apos;t sell this data or use it for advertising, and you can reset everything JUKE has learned at any time on the JUKE page (legitimate interests: showing you relevant content).</p>
          ),
        },
        {
          id: "royalties",
          title: "Royalties",
          body: (
            <>
            <p>If you import royalty statements, we store the lines in them (track titles, ISRCs, stores, countries, quantities and amounts) and the exchange rates you confirm, so we can show your totals and spot money you may be missing. Only you can see them. You can remove a statement at any time, which deletes its lines. We also include your own GRID sales and licences. We don&apos;t share this data with anyone.</p>
            <p>If you register songs or recordings in Rights, we store their details, the splits you enter (names, roles, shares and, if you add them, society and IPI numbers) and the evidence you upload or link. Evidence files are kept in private storage: only you, the GRID members you list on that record, and GRID&apos;s team can open them. We keep a permanent history of changes to each record so ownership can be checked later. If two members register the same ISWC or ISRC, GRID reviews both claims and their evidence.</p>
            </>
          ),
        },
        {
          id: "gear",
          title: "Selling and buying gear",
          body: (
            <p>When you list gear, we show your town or area and the first part of your postcode (for example E8), never your full address. We look up the rough location of that postcode area with postcodes.io (public Office for National Statistics data) so buyers can search nearby. When someone buys gear for delivery, Stripe collects their delivery address and we share it with the seller only so they can send it. Order steps (sent, tracking, received, problems) are kept for our records and to settle disputes. If you save gear, make offers or set up &ldquo;Alert me&rdquo; searches, we keep those so we can tell you (in GRID and by email) about price drops, replies to offers and new matching gear; every alert email has a one-click link to stop it.</p>
          ),
        },
        {
          id: "transfers",
          title: "International transfers",
          body: (
            <p>Some providers process data outside the UK, for example in the EU or the USA. When they do, we rely on UK adequacy regulations or the UK International Data Transfer Agreement / Addendum, so your data stays protected.</p>
          ),
        },
        {
          id: "keep",
          title: "How long we keep it",
          body: (
            <p>We keep your account data while your account is open. When you close it we delete or anonymise your personal data within 30 days, except where we must keep it longer: payment and tax records for 6 years, and records needed for security, fraud or legal claims for as long as needed. Contact messages are kept for up to 2 years.</p>
          ),
        },
        {
          id: "security",
          title: "How we protect it",
          body: (
            <p>Data is encrypted in transit (HTTPS) and at rest. Access to each table is restricted by row-level security, so members can only read what they are allowed to. Payments are handled by Stripe, which is PCI-DSS certified. We use rate limits, spam checks and security headers, and limit staff access to what is needed. No system is perfect: please use a strong, unique password, and tell us about any security concern through the Contact page.</p>
          ),
        },
        {
          id: "rights",
          title: "Your rights",
          body: (
            <>
              <p>You have the right to access your data, correct it, delete it, restrict or object to how we use it, receive a copy in a portable format, and withdraw consent at any time. You can update most of your details in <Link href="/settings">Settings</Link>. You can download a copy of your data at any time in <Link href="/settings/privacy">Settings → Privacy</Link>, where you can also block accounts. A block stops the other person messaging, connecting with or following you and hides your profile and posts from each other; we keep the block record until you unblock. Marketing emails are only sent if you opted in, and each one has an unsubscribe link.</p>
              <p>To make a request, use the <Link href="/contact">Contact page</Link> (topic: &ldquo;Copyright, privacy or legal request&rdquo;). We&apos;ll reply within one month. If you&apos;re unhappy with how we handle your data, you can complain to the Information Commissioner&apos;s Office at <a href="https://ico.org.uk" target="_blank" rel="noopener noreferrer">ico.org.uk</a>.</p>
            </>
          ),
        },
        {
          id: "children",
          title: "Children",
          body: <p>GRID isn&apos;t meant for children under 13, and we don&apos;t knowingly collect their data. If you believe a child under 13 has an account, please tell us and we&apos;ll delete it.</p>,
        },
        {
          id: "changes",
          title: "Changes to this policy",
          body: <p>If we make important changes, we&apos;ll let you know before they take effect, for example by email or a notice on GRID. The date at the top shows when it was last updated.</p>,
        },
      ]}
    />
  );
}
