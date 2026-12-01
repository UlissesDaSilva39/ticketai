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
