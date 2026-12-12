// Notification categories: two switches each (in the app / by email).
// Pure: safe to import from client components and tests.

export type CategoryId = "orders" | "problems" | "messages" | "reviews" | "social" | "events" | "billing" | "promo";
export type Channel = "app" | "email";
export type CategorySetting = { app: boolean; email: boolean };
export type NotificationPrefs = Record<CategoryId, CategorySetting>;

export const CATEGORIES: { id: CategoryId; label: string; hint: string; locked?: boolean }[] = [
  { id: "orders", label: "Orders & payments", hint: "Sales, purchases, shipping, refunds, payouts, agreements to sign", locked: true },
  { id: "problems", label: "Problems & disputes", hint: "Case updates and deadlines", locked: true },
  { id: "messages", label: "Messages", hint: "New messages and booking requests" },
  { id: "reviews", label: "Reviews", hint: "Review requests and replies" },
  { id: "social", label: "Followers & connections", hint: "New followers, friend requests, likes and mentions" },
  { id: "events", label: "Events & sessions", hint: "Reminders for things you're going to, live sessions" },
  { id: "billing", label: "Plan & billing", hint: "Renewal reminders, price and fee changes", locked: true },
  { id: "promo", label: "GRID news & offers", hint: "Tips, new features, offers" },
];

export const CATEGORY_IDS = CATEGORIES.map((c) => c.id);
export const isCategory = (v: unknown): v is CategoryId => typeof v === "string" && (CATEGORY_IDS as string[]).includes(v);
/** Money, disputes and billing always show in the app (email can still be turned off). */
export const isLocked = (c: CategoryId) => !!CATEGORIES.find((x) => x.id === c)?.locked;

export const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = {
  orders: { app: true, email: true },
  problems: { app: true, email: true },
  messages: { app: true, email: true },
  reviews: { app: true, email: true },
  social: { app: true, email: true },
  events: { app: true, email: true },
  billing: { app: true, email: true },
  promo: { app: false, email: false },
};

const TYPE_CATEGORY: Record<string, CategoryId> = {
  marketplace_sale: "orders",
  service_order: "orders",
  licence_sale: "orders",
  licence_purchase: "orders",
  remix_stems: "orders",
  withdrawal: "orders",
  payout: "orders",
  order: "orders",
  writers: "orders",
  problem: "problems",
  dispute: "problems",
  message: "messages",
  messages: "messages",
  booking: "messages",
  booking_response: "messages",
  group: "messages",
  review_request: "reviews",
  review: "reviews",
  friend_request: "social",
  friend_accepted: "social",
  follow: "social",
  likes: "social",
  mention: "social",
  wall: "social",
  posts: "social",
  referral: "social",
  event_booked: "orders",
  event_reminder: "events",
  event: "events",
  live: "events",
  remix: "events",
  pro: "billing",
  plan_renewal: "billing",
  terms_change: "billing",
  promo: "promo",
  newsletter: "promo",
};

/** The category a notification type belongs to (null: not covered, always delivered). */
export function categoryOf(type: string): CategoryId | null {
  if (TYPE_CATEGORY[type]) return TYPE_CATEGORY[type];
  if (type.startsWith("problem")) return "problems";
  if (type.startsWith("review")) return "reviews";
  return null;
}

/** Updates the email backup sends on if they're still unread after 24 hours. */
export function isImportant(type: string) {
  const c = categoryOf(type);
  return c === "orders" || c === "problems" || c === "billing";
}

// Older per-type switches (notification_preferences), used until the member saves the new settings.
type OldPrefs = Partial<Record<"friend_request" | "friend_accepted" | "message" | "follow" | "event_booked" | "event_reminder" | "review_request" | "promo", boolean | null>>;

/** Full settings: saved values first, then the older switches, then defaults. Locked categories stay on in the app. */
export function resolvePrefs(saved: unknown, old?: OldPrefs | null): NotificationPrefs {
  const out = structuredClone(DEFAULT_NOTIFICATION_PREFS);
  if (old) {
    const off = (k: keyof OldPrefs) => old[k] === false;
    if (off("message")) out.messages.app = false;
    if (off("review_request")) out.reviews.app = false;
    if (off("event_reminder")) out.events.app = false;
    if (off("friend_request") && off("friend_accepted") && off("follow")) out.social.app = false;
    if (old.promo === true) out.promo.app = true;
  }
  if (saved && typeof saved === "object") {
    for (const [k, v] of Object.entries(saved as Record<string, unknown>)) {
      if (!isCategory(k) || !v || typeof v !== "object") continue;
      const s = v as Partial<CategorySetting>;
      if (typeof s.app === "boolean") out[k].app = s.app;
      if (typeof s.email === "boolean") out[k].email = s.email;
    }
  }
  for (const c of CATEGORY_IDS) if (isLocked(c)) out[c].app = true;
  return out;
}

/** Whether a notification of this type may be sent on this channel. */
export function allows(prefs: NotificationPrefs, type: string, channel: Channel) {
  const c = categoryOf(type);
  if (!c) return true;
  if (channel === "app" && isLocked(c)) return true;
  return prefs[c][channel];
}
