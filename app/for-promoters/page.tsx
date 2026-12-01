import type { Metadata } from "next";
import { BarChart3, Bell, Megaphone, PiggyBank, Pin, Palette, Sparkles, Wallet } from "lucide-react";
import BusinessLanding, { type Landing } from "@/components/business/BusinessLanding";

export const metadata: Metadata = {
  title: "Sell tickets free — no commission | GRID",
  description:
    "Free to use. No monthly fee. No per-ticket commission. Keep 100% of what your fans pay. Built-in campaign tracking and 3-day payouts.",
};

const page: Landing = {
  eyebrow: "For promoters",
  EyebrowIcon: Megaphone,
  title: ["Sell more tickets.", "Pay no commission."],
  intro: "Free to use. No monthly fee. No per-ticket cut. Keep 100% of what your fans pay.",
  primary: { href: "/promoters/join", label: "Start selling — it's free" },
  note: "No credit card. No setup. Takes 5 minutes.",
  stats: [
    { value: "£0", label: "Commission" },
    { value: "3 days", label: "To get paid" },
    { value: "5 min", label: "To set up" },
  ],
  benefits: [
    { Icon: PiggyBank, title: "£0 commission", text: "Other platforms take 3.5% + 49p per ticket. We take £0. You pay only the Stripe processing fee that any payment processor charges." },
    { Icon: BarChart3, title: "Know what works", text: "Built-in click tracking, conversion attribution, and channel analytics. See exactly which Instagram post or email sold your tickets." },
    { Icon: Wallet, title: "Get paid in 3 days", text: "Money in your account 3 days after your event, not 30. No waiting around for payouts that should have been yours already." },
  ],
  compare: {
    heading: "How we compare",
    columns: ["", "Eventbrite", "Dice", "GRID"],
    rows: [
      ["Listing fee", "£0", "£0", "£0"],
      ["Per-ticket commission", "3.5% + 49p", "~5%", "£0"],
      ["Payout delay", "5–30 days", "5 days", "3 days"],
      ["Built-in campaign tracking", "No", "No", "Yes"],
      ["Click & conversion attribution", "No", "No", "Yes"],
      ["AI campaign builder", "No", "No", "Coming"],
      ["Free to start", "Yes", "Yes", "Yes"],
    ],
  },
  steps: [
    { title: "Create your event", text: "Title, date, venue, ticket types. Takes 5 minutes." },
    { title: "Share your link", text: "One unique URL. Post it anywhere — Instagram, email, WhatsApp." },
    { title: "Track every sale", text: "Real-time dashboard: clicks, conversions, revenue, channel performance." },
    { title: "Get paid", text: "Money in your account 3 days after your event." },
  ],
  extras: {
    heading: "Optional extras",
    intro: "You only pay if you want them. Core ticketing stays free forever.",
    items: [
      { Icon: Pin, title: "Featured placement", price: "from £19/day", text: "Pin your event to the top of search results in your city." },
      { Icon: Bell, title: "Push to your followers", price: "from £9 per blast", text: "Notify everyone who follows you on GRID." },
      { Icon: Sparkles, title: "AI Campaign Builder", price: "coming soon", text: "Describe your goal. AI writes your audience, budget, ads, and captions." },
      { Icon: Palette, title: "Custom branding", price: "contact us", text: "Your logo, your colours, your domain on every ticket." },
    ],
  },
  cta: { title: "Ready to sell?", text: "Create your first event in 5 minutes. Keep every penny.", href: "/promoters/join", label: "Create your first event — free" },
};

export default function ForPromotersPage() {
  return <BusinessLanding d={page} />;
}
