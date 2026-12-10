// Fees GRID charges, in one place so the checkout page and the server always agree.
import { FEATURES } from "@/lib/entitlements/catalog";

/** Booking fee added to ticket orders (paid by the buyer, kept by GRID). */
export const TICKET_BOOKING_FEE_RATE = 0.05;

/** Default GRID selling fee (10%, or 5% for Premium). The server reads the live rate from the plan engine: lib/entitlements. */
export const SELLER_FEE_RATE = FEATURES.seller_fee_rate.values.free;
export const PREMIUM_SELLER_FEE_RATE = FEATURES.seller_fee_rate.values.premium;
export const sellerFeeRate = (tier: string | null | undefined) => (tier === "premium" ? PREMIUM_SELLER_FEE_RATE : SELLER_FEE_RATE);
export const feePercentLabel = (rate: number) => `${Math.round(rate * 100)}%`;

/** Booking fee in pounds for a ticket subtotal in pounds (rounded to the penny). */
export const ticketBookingFee = (subtotalPounds: number) => (subtotalPounds > 0 ? Math.round(subtotalPounds * TICKET_BOOKING_FEE_RATE * 100) / 100 : 0);

// ---- Honest prices (UK DMCC Act 2024: no fees added only at checkout) ----
// Every price shown to a buyer includes GRID's fee; the fee is shown inside the price, never added later.
// The buyer pays exactly what is shown, and the money split is unchanged.

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Booking fee for one ticket, in pounds. */
export const ticketFeeEach = (facePounds: number) => (facePounds > 0 ? round2(facePounds * TICKET_BOOKING_FEE_RATE) : 0);
/** What one ticket costs the buyer, in pounds (face value + booking fee). */
export const ticketAllIn = (facePounds: number) => round2(facePounds + ticketFeeEach(facePounds));

type TicketTypeLike = { name?: unknown; price?: unknown; quantity?: unknown; hidden?: unknown; active?: unknown; sold_out?: unknown };

/** True when this ticket type can be bought right now (not hidden, not closed, not sold out). */
export function ticketOnSale(t: TicketTypeLike, sold?: Map<string, number>): boolean {
  const price = Number(t?.price);
  if (!Number.isFinite(price) || price < 0) return false;
  if (t.hidden === true || t.active === false || t.sold_out === true) return false;
  const q = t.quantity === undefined || t.quantity === null || t.quantity === "" ? null : Number(t.quantity);
  if (q !== null && Number.isFinite(q)) {
    if (q <= 0) return false;
    if (sold && (sold.get(String(t.name ?? "")) ?? 0) >= q) return false;
  }
  return true;
}

/**
 * The lowest price a buyer can actually pay for one ticket right now, in pounds, booking fee included.
 * Sold-out, hidden and closed ticket types never set it. null = nothing on sale; 0 = free.
 */
export function ticketFromAllIn(types: unknown, sold?: Map<string, number>): number | null {
  if (!Array.isArray(types) || !types.length) return null;
  const on = (types as TicketTypeLike[]).filter((t) => t && ticketOnSale(t, sold)).map((t) => Number(t.price));
  if (!on.length) return null;
  const paid = on.filter((p) => p > 0);
  return paid.length ? ticketAllIn(Math.min(...paid)) : 0;
}

/**
 * Booking fee for a ticket order, in pounds. Without a promo code it is the sum of each ticket's fee,
 * so "£16.80 each" always adds up exactly; with a promo code it is 5% of the discounted subtotal.
 */
export function ticketOrderFee(lines: { price: number; qty: number }[], discountPounds = 0): number {
  if (discountPounds > 0) {
    const sub = lines.reduce((s, l) => s + l.price * l.qty, 0);
    return ticketBookingFee(Math.max(0, sub - discountPounds));
  }
  return round2(lines.reduce((s, l) => s + ticketFeeEach(l.price) * l.qty, 0));
}

/** "£16.80" from pounds. */
export const poundsLabel = (n: number) => `£${n.toFixed(2)}`;

/**
 * Beats, packs, merch, licences and stems: what the buyer pays for an item, GRID fee included.
 * Same rounding as checkout (fee = round(price × rate)), so the shown price is exactly what's charged.
 */
export const sellerFeeOn = (pence: number, rate: number) => Math.round(pence * rate);
export const withSellerFee = (pence: number, rate: number) => pence + sellerFeeOn(pence, rate);
