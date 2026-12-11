import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = { title: "Booking offers | GRID", description: "Booking offers you've received and sent, with held payment through GRID." };

export default function BookingsLayout({ children }: { children: ReactNode }) {
  return children;
}
