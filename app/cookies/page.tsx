import Link from "next/link";
import LegalDoc from "@/components/legal/LegalDoc";
import CookieSettingsButton from "@/components/consent/CookieSettingsButton";

export const metadata = { title: "Cookie Policy | GRID", description: "Which cookies GRID uses and how to control them." };

const ESSENTIAL = [
  ["sb-…-auth-token", "GRID (Supabase)", "Keeps you logged in securely", "Until you log out (refreshed while you use GRID)"],
  ["grid_consent", "GRID", "Remembers your cookie choice", "12 months"],
  ["__stripe_mid, __stripe_sid", "Stripe", "Fraud prevention during payment (only on Stripe checkout)", "Up to 1 year / 30 minutes"],
];
const STORAGE = [
  ["grid-theme", "Your light or dark mode choice"],
  ["grid:start-earning-hidden, guide settings", "Remembers things you closed, such as checklists and the Remi guide"],
];
const OPTIONAL = [
  ["YouTube (youtube-nocookie.com)", "Plays videos and live streams", "Set by Google; see Google's privacy policy"],
  ["Twitch", "Plays live streams", "Set by Twitch/Amazon"],
  ["Spotify", "Plays tracks and playlists", "Set by Spotify"],
  ["SoundCloud", "Plays tracks", "Set by SoundCloud"],
];

export default function CookiesPage() {
  return (
    <LegalDoc
      title="Cookie Policy"
      current="/cookies"
      intro="Cookies are small files a website stores on your device. GRID uses as few as possible: only the ones needed to run the site, plus music and video players if you allow them. We don't use advertising or cross-site tracking cookies."
      sections={[
        {
          id: "choice",
          title: "Your choice",
          body: (
            <>
              <p>When you first visit GRID we ask whether to allow optional cookies. &ldquo;Essential only&rdquo; still lets you use everything; players then show a &ldquo;Load&rdquo; button and only set cookies when you click it.</p>
              <p>
                <CookieSettingsButton className="inline-flex items-center px-5 py-2.5 rounded-full font-bold text-white bg-emerald-600 hover:bg-emerald-700 no-underline">Change cookie settings</CookieSettingsButton>
              </p>
              <p>You can also block or delete cookies in your browser settings, but if you block essential cookies you won&apos;t be able to log in.</p>
            </>
          ),
        },
        {
          id: "essential",
          title: "Essential cookies (always on)",
          body: (
            <table>
              <thead><tr><th>Name</th><th>Set by</th><th>Purpose</th><th>Lasts</th></tr></thead>
              <tbody>{ESSENTIAL.map((r) => <tr key={r[0]}>{r.map((c) => <td key={c}>{c}</td>)}</tr>)}</tbody>
            </table>
          ),
        },
        {
          id: "storage",
          title: "Settings saved in your browser",
          body: (
            <>
              <p>These are stored in your browser (local storage), are never sent to us, and only remember choices you made:</p>
              <table>
                <thead><tr><th>Name</th><th>Purpose</th></tr></thead>
                <tbody>{STORAGE.map((r) => <tr key={r[0]}>{r.map((c) => <td key={c}>{c}</td>)}</tr>)}</tbody>
              </table>
            </>
          ),
        },
        {
          id: "optional",
          title: "Optional: music and video players",
          body: (
            <>
              <p>Only set if you choose &ldquo;Accept all&rdquo; or click to load a player:</p>
              <table>
                <thead><tr><th>Provider</th><th>Purpose</th><th>Details</th></tr></thead>
                <tbody>{OPTIONAL.map((r) => <tr key={r[0]}>{r.map((c) => <td key={c}>{c}</td>)}</tr>)}</tbody>
              </table>
            </>
          ),
        },
        {
          id: "more",
          title: "More information",
          body: <p>See our <Link href="/privacy">Privacy Policy</Link> for how we handle personal data, and <a href="https://ico.org.uk/for-the-public/online/cookies/" target="_blank" rel="noopener noreferrer">the ICO&apos;s guide to cookies</a>.</p>,
        },
      ]}
    />
  );
}
