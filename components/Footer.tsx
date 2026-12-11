import Link from "next/link";
import CookieSettingsButton from "@/components/consent/CookieSettingsButton";
import GuestOnly from "@/components/GuestOnly";

// Links only shown to visitors who aren't logged in.
const GUEST_ONLY = new Set(["/signup", "/login"]);

const COLUMNS: { title: string; links: [string, string][] }[] = [
  {
    title: "Product",
    links: [
      ["/network", "Network"],
      ["/jobs", "Jobs"],
      ["/marketplace", "Marketplace"],
      ["/licensing", "Licensing"],
      ["/services", "Services"],
      ["/live", "GRID LIVE"],
      ["/events", "Events"],
      ["/pro", "Pricing"],
    ],
  },
  {
    title: "For business",
    links: [
      ["/industry", "Hire talent"],
      ["/industry#learn", "Learn with GRID"],
      ["/for-promoters", "For promoters"],
      ["/for-venues", "For venues"],
      ["/advertise", "Advertise"],
      ["/boost", "Boost"],
      ["/billboard", "Billboard"],
    ],
  },
  {
    title: "Company",
    links: [
      ["/about", "About"],
      ["/faq", "Help & FAQ"],
      ["/contact", "Contact us"],
      ["/signup", "Sign up"],
      ["/login", "Log in"],
    ],
  },
];

const link = "hover:text-emerald-400 transition-colors focus:outline-none focus-visible:text-emerald-400 focus-visible:underline";

export default function Footer() {
  return (
    <footer className="bg-zinc-900 text-gray-400 mt-16" aria-labelledby="footer-heading">
      <h2 id="footer-heading" className="sr-only">Footer</h2>
      <div className="max-w-6xl mx-auto px-4 pt-12 pb-8">
        <div className="grid grid-cols-2 md:grid-cols-5 gap-8 mb-10">
          <div className="col-span-2 md:col-span-1">
            <Link href="/" className="text-white font-bold text-xl">GRID</Link>
            <p className="text-sm mt-3 leading-6">The music industry network. Find collaborators, book sessions, get paid.</p>
            <GuestOnly>
              <Link href="/signup" className="inline-block mt-4 px-4 py-2 rounded-full text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700 transition-colors">
                Join free
              </Link>
            </GuestOnly>
          </div>
          {COLUMNS.map((c) => (
            <nav key={c.title} aria-label={c.title}>
              <p className="text-white font-bold text-sm mb-3">{c.title}</p>
              <ul className="space-y-2 text-sm">
                {c.links.map(([href, label]) =>
                  GUEST_ONLY.has(href) ? (
                    <GuestOnly key={href}>
                      <li><Link href={href} className={link}>{label}</Link></li>
                    </GuestOnly>
                  ) : (
                    <li key={href}><Link href={href} className={link}>{label}</Link></li>
                  )
                )}
              </ul>
            </nav>
          ))}
          <nav aria-label="Legal">
            <p className="text-white font-bold text-sm mb-3">Legal</p>
            <ul className="space-y-2 text-sm">
              <li><Link href="/terms" className={link}>Terms of Service</Link></li>
              <li><Link href="/privacy" className={link}>Privacy Policy</Link></li>
              <li><Link href="/cookies" className={link}>Cookie Policy</Link></li>
              <li><Link href="/refund-policy" className={link}>Refund Policy</Link></li>
              <li><CookieSettingsButton className={`${link} text-left`} /></li>
            </ul>
          </nav>
        </div>
        <div className="border-t border-zinc-800 pt-6 flex flex-col md:flex-row items-center justify-between gap-3 text-xs">
          <p>© {new Date().getFullYear()} GRID Music Ltd. All rights reserved. Registered in England and Wales.</p>
          <p className="flex items-center gap-1.5">
            <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
            Secure payments by Stripe
          </p>
          {/* Social links: add GRID's real profile URLs here when the accounts exist. */}
        </div>
      </div>
    </footer>
  );
}
