import type { Metadata } from "next";
import { BarChart3, Building2, Coins, Gift } from "lucide-react";
import BusinessLanding, { type Landing } from "@/components/business/BusinessLanding";

export const metadata: Metadata = {
  title: "List your venue free — get discovered | GRID",
  description:
    "Free to list. Get booked by promoters. Earn a share of every ticket sold at your venue. No monthly fee. No 12-month contract.",
};

const page: Landing = {
  eyebrow: "For venues",
  EyebrowIcon: Building2,
  title: ["List your venue.", "Get discovered."],
  intro: "Free to list. Get booked by promoters. Earn a share of every ticket sold at your venue.",
  primary: { href: "/venues/join", label: "List your venue — free" },
  note: "No contract. No monthly fee. Live in 5 minutes.",
  stats: [
    { value: "£0", label: "Listing fee" },
    { value: "None", label: "Contract" },
    { value: "3 days", label: "To get paid" },
  ],
  benefits: [
    { Icon: Gift, title: "Free forever", text: "No listing fee. No monthly subscription. No 12-month contract. List your venue and start getting inquiries." },
    { Icon: Coins, title: "Earn on every ticket", text: "You get a share of every ticket sold for events at your venue. Paid out 3 days after the event, not 30." },
    { Icon: BarChart3, title: "See real numbers", text: "Occupancy, average ticket price, repeat bookings. Analytics venues have never had — in real time." },
  ],
  compare: {
    heading: "What you actually get",
    columns: ["", "Most venue platforms", "GRID"],
    rows: [
      ["Listing fee", "£100+ / month", "£0"],
      ["Contract", "12 months", "None"],
      ["Revenue share", "Platform keeps it", "You earn it"],
      ["Direct promoter contact", "No", "Yes"],
      ["Real-time analytics", "No", "Yes"],
      ["Payout time", "30+ days", "3 days"],
      ["Cancel anytime", "No", "Yes"],
    ],
  },
  steps: [
    { title: "List your venue", text: "Name, address, capacity, photos. Takes 5 minutes." },
    { title: "Get discovered", text: "Promoters browse and message you directly. No middlemen." },
    { title: "Host the event", text: "We handle tickets, payments, check-in. You run the show." },
    { title: "Get paid", text: "Your revenue share, 3 days after the event." },
  ],
  cta: { title: "Ready to fill your calendar?", text: "List your venue free. Start getting inquiries this week.", href: "/venues/join", label: "List your venue — free" },
};

export default function ForVenuesPage() {
  return <BusinessLanding d={page} />;
}
