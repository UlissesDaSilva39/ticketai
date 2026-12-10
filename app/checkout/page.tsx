 "use client";

import { useState, useEffect, Suspense } from "react";
import { ticketAllIn, ticketFeeEach, ticketOnSale, ticketOrderFee } from "@/lib/fees";
import { useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import type { Event } from "@/lib/types";
import SeatMap from "@/components/SeatMap";

function CheckoutContent() {
  const searchParams = useSearchParams();
  const eventId = searchParams.get("event") || "";
  const campaignCode = searchParams.get("campaign") || "";
  const [event, setEvent] = useState<Event | null>(null);
  const [selectedTickets, setSelectedTickets] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [selectedSeats, setSelectedSeats] = useState<Array<{ label: string; price: number; row: string }>>([]);

  const [reservedSeats, setReservedSeats] = useState<string[]>([]);
  // Tickets left per type (null = no limit), so sold-out tickets can't be picked.
  const [left, setLeft] = useState<Record<string, number | null>>({});
  const totalQty = Object.values(selectedTickets).reduce((a, b) => a + b, 0);
  useEffect(() => { setSelectedSeats([]); }, [totalQty]);
  useEffect(() => {
    if (!eventId) return;
    fetch("/api/events/" + eventId + "/reserved-seats")
      .then((r) => r.json())
      .then((d) => setReservedSeats(d.seats || []))
      .catch(() => {});
  }, [eventId]);

  useEffect(() => {
    if (!eventId) { setLoading(false); return; }
    const supabase = createClient();
    Promise.all([
      supabase.from("events").select("*").eq("id", eventId).single(),
      fetch("/api/events/" + eventId + "/availability").then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ]).then(([{ data }, avail]) => {
      const counts: Record<string, number | null> = avail?.left ?? {};
      setLeft(counts);
      if (data) {
        setEvent(data as Event);
        // Start with the first ticket that's on sale.
        const first = (data.ticket_types ?? []).find((t: { name: string }) => ticketOnSale(t) && counts[t.name] !== 0);
        if (first) setSelectedTickets({ [first.name]: 1 });
      }
      setLoading(false);
    });
  }, [eventId]);

  // Promo code state
  const [promoCode, setPromoCode] = useState("");
  const [appliedPromo, setAppliedPromo] = useState<{
    code: string;
    discount_type: "percent" | "fixed";
    discount_value: number;
  } | null>(null);
  const [promoError, setPromoError] = useState("");
  const [applyingPromo, setApplyingPromo] = useState(false);

  const subtotal = event?.ticket_types?.reduce((sum, t) => sum + (selectedTickets[t.name] || 0) * Number(t.price), 0) || 0;

  const discountAmount = appliedPromo
    ? appliedPromo.discount_type === "percent"
      ? subtotal * (appliedPromo.discount_value / 100)
      : Math.min(appliedPromo.discount_value, subtotal)
    : 0;

  const discountedSubtotal = Math.max(0, subtotal - discountAmount);
  // Same rule as the server (lib/fees): prices are shown with the booking fee included.
  const lines = (event?.ticket_types ?? []).filter((t) => (selectedTickets[t.name] || 0) > 0).map((t) => ({ price: Number(t.price), qty: selectedTickets[t.name] || 0 }));
  const processingFee = ticketOrderFee(lines, discountAmount);
  const total = Math.round((discountedSubtotal + processingFee) * 100) / 100;

  async function applyPromo() {
    if (!promoCode.trim()) return;
    setApplyingPromo(true);
    setPromoError("");
    try {
      const res = await fetch("/api/promo/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: promoCode.trim(), eventId }),
      });
      const data = await res.json();
      if (!data.valid) {
        setPromoError(data.error || "Invalid code");
        setAppliedPromo(null);
      } else {
        setAppliedPromo(data.promo);
      }
    } catch {
      setPromoError("Could not validate code");
    } finally {
      setApplyingPromo(false);
    }
  }

  const handleCheckout = async () => {
    setProcessing(true);
    try {
      const tickets = Object.entries(selectedTickets)
        .filter(([, qty]) => qty > 0)
        .map(([name, qty]) => ({ name, qty }));

      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventId,
          tickets,
          seats: selectedSeats,
          campaignCode,
          promoCode: appliedPromo?.code || null,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Checkout failed");

      if (data.url) {
        window.location.href = data.url;
      } else {
        window.location.href = "/confirmation";
      }
    } catch (err) {
      alert(err instanceof Error ? err.message : "Checkout failed");
      setProcessing(false);
    }
  };

  if (loading) return <div className="p-20 text-center">Loading...</div>;
  if (!event) return <div className="p-20 text-center">Event not found</div>;

  // The quantity buttons change the ticket type that is picked (not always the first one).
  const firstName = Object.keys(selectedTickets).find((n) => (selectedTickets[n] || 0) > 0) || event.ticket_types?.[0]?.name || "";
  const currentQty = selectedTickets[firstName] || 1;

  return (
    <div className="max-w-3xl mx-auto px-4 py-12">
      <h1 className="text-5xl font-bold mb-2" style={{ fontFamily: "var(--font-antonio)" }}>CHECKOUT</h1>
      <p className="text-gray-500 dark:text-gray-400 mb-8">{event.title}</p>
      <div className="space-y-8">
        <section>
          <h2 className="text-2xl font-bold mb-4" style={{ fontFamily: "var(--font-antonio)" }}>1. SELECT TICKET TYPE</h2>
          <div className="space-y-3">
            {event.ticket_types?.map((t) => {
              const onSale = ticketOnSale(t) && left[t.name] !== 0;
              const face = Number(t.price);
              return (
                <label key={t.name} className={"flex items-center justify-between p-4 border-2 rounded-lg " + (onSale ? "cursor-pointer " : "opacity-60 cursor-not-allowed ") + (selectedTickets[t.name] ? "border-black bg-gray-50 dark:bg-gray-950" : "border-gray-200 dark:border-gray-800")}>
                  <div className="flex items-center gap-3">
                    <input type="radio" name="ticketType" disabled={!onSale} checked={!!selectedTickets[t.name]} onChange={() => setSelectedTickets({ [t.name]: 1 })} className="w-5 h-5" />
                    <div>
                      <p className="font-medium">{t.name}</p>
                      <p className="text-xs text-gray-500 dark:text-gray-400">{!onSale ? (left[t.name] === 0 ? "Sold out" : "Not on sale") : face > 0 ? `£${face.toFixed(2)} ticket + £${ticketFeeEach(face).toFixed(2)} booking fee` : "Free"}</p>
                    </div>
                  </div>
                  <span className={"font-bold " + (onSale ? "" : "line-through text-gray-400")}>£{ticketAllIn(face).toFixed(2)}</span>
                </label>
              );
            })}
          </div>
        </section>

        {event?.seatmap_config && event.seatmap_config.rows?.length > 0 && (
          <section>
            <h2 className="text-2xl font-bold mb-4" style={{ fontFamily: "var(--font-antonio)" }}>PICK YOUR SEATS</h2>
            <SeatMap
              key={totalQty}
              config={event.seatmap_config}
              reservedSeats={reservedSeats}
              maxSelectable={totalQty || 1}
              onChange={setSelectedSeats}
            />
            {selectedSeats.length > 0 && (
              <p className="text-sm text-gray-600 dark:text-gray-400 mt-3">Selected seats: {selectedSeats.map((s) => s.label).join(", ")}</p>
            )}
          </section>
        )}

        <section>
          <h2 className="text-2xl font-bold mb-4" style={{ fontFamily: "var(--font-antonio)" }}>2. QUANTITY</h2>
          <div className="flex items-center gap-4">
            <button onClick={() => { if (currentQty > 1) setSelectedTickets({ ...selectedTickets, [firstName]: currentQty - 1 }); }} className="w-12 h-12 rounded-full border-2 border-gray-200 dark:border-gray-800 flex items-center justify-center hover:border-black text-xl">-</button>
            <span className="text-2xl font-bold w-12 text-center">{currentQty}</span>
            <button onClick={() => { const max = left[firstName]; if (max === undefined || max === null || currentQty < max) setSelectedTickets({ ...selectedTickets, [firstName]: currentQty + 1 }); }} className="w-12 h-12 rounded-full border-2 border-gray-200 dark:border-gray-800 flex items-center justify-center hover:border-black text-xl">+</button>
          </div>
        </section>

        <section className="bg-gray-50 dark:bg-gray-950 rounded-lg p-6">
          <h2 className="text-2xl font-bold mb-4" style={{ fontFamily: "var(--font-antonio)" }}>ORDER SUMMARY</h2>
          <div className="space-y-3">
            {Object.entries(selectedTickets).filter(([, qty]) => qty > 0).map(([name, qty]) => {
              const t = event.ticket_types.find((x) => x.name === name);
              if (!t) return null;
              const each = appliedPromo ? Number(t.price) : ticketAllIn(Number(t.price));
              return (
                <div key={name} className="flex justify-between">
                  <span>{name} x {qty}{Number(t.price) > 0 && <span className="block text-xs text-gray-500 dark:text-gray-400">You pay £{each.toFixed(2)} each{appliedPromo ? " before your discount" : ""}</span>}</span>
                  <span className="font-semibold">£{(each * qty).toFixed(2)}</span>
                </div>
              );
            })}

            {!appliedPromo && (
              <div className="pt-3 border-t border-gray-200 dark:border-gray-800">
                <div className="flex gap-2">
                  <input
                    value={promoCode}
                    onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                    placeholder="Promo code"
                    className="flex-1 rounded-lg border border-gray-300 bg-white dark:bg-gray-900 px-4 py-2 text-sm outline-none focus:border-black"
                  />
                  <button
                    type="button"
                    onClick={applyPromo}
                    disabled={applyingPromo || !promoCode.trim()}
                    className="rounded-lg border border-black px-4 py-2 text-sm font-medium hover:bg-black hover:text-white disabled:opacity-50"
                  >
                    {applyingPromo ? "..." : "Apply"}
                  </button>
                </div>
                {promoError && <p className="text-xs text-red-600 mt-2">{promoError}</p>}
              </div>
            )}

            {appliedPromo && (
              <div className="flex justify-between text-sm text-green-700 pt-3 border-t border-gray-200 dark:border-gray-800">
                <span>Discount ({appliedPromo.code})</span>
                <span>-£{discountAmount.toFixed(2)}</span>
              </div>
            )}

            {appliedPromo
              ? <div className="flex justify-between text-sm text-gray-500 dark:text-gray-400"><span>Booking fee</span><span>£{processingFee.toFixed(2)}</span></div>
              : processingFee > 0 && <div className="flex justify-between text-xs text-gray-500 dark:text-gray-400"><span>Includes booking fee</span><span>£{processingFee.toFixed(2)}</span></div>}
            <div className="flex justify-between font-bold text-xl pt-3 border-t border-gray-300"><span>Total</span><span>£{total.toFixed(2)}</span></div>
          </div>
        </section>

        <button onClick={handleCheckout} disabled={processing} className="w-full py-5 bg-black text-white text-lg font-medium rounded-full hover:bg-gray-800 disabled:opacity-50">
          {processing ? "Redirecting to Stripe..." : "Confirm & Pay £" + total.toFixed(2)}
        </button>
      </div>
    </div>
  );
}

export default function CheckoutPage() {
  return (
    <Suspense fallback={<div className="p-20 text-center">Loading...</div>}>
      <CheckoutContent />
    </Suspense>
  );
}


