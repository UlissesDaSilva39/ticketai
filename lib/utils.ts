import { ticketFromAllIn } from "@/lib/fees";
/** "From £16.80": the cheapest ticket on sale, booking fee included (UK law: no fees added at checkout). */
export function priceFrom(ticketTypes: any[] | null | undefined): string {
  if (!Array.isArray(ticketTypes) || ticketTypes.length === 0) return "TBA";
  const from = ticketFromAllIn(ticketTypes);
  if (from === null) return "Sold out";
  if (from === 0) return "Free";
  return `From £${from.toFixed(2)}`;
}
