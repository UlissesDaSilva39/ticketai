import Stripe from "stripe";

// Automated tests can point Stripe at a local fake (e.g. STRIPE_API_HOST_FOR_TESTS=127.0.0.1:54323).
// Never set this on the live site: without it, Stripe's real API is used as normal.
const testHost = process.env.STRIPE_API_HOST_FOR_TESTS;
const testTarget = testHost ? { host: testHost.split(":")[0], port: Number(testHost.split(":")[1]) || 80, protocol: "http" as const } : {};

export const stripe = new Stripe(process.env.STRIPE_SECRET_KEY || "sk_not_configured", { // placeholder: app builds without Stripe; payments fail until STRIPE_SECRET_KEY is added
  typescript: true,
  ...testTarget,
});
