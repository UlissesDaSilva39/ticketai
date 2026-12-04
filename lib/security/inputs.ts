// Small input checks shared by API routes (pure, unit-tested).

/** "https://Maya-Merch.myshopify.com/" → "maya-merch.myshopify.com"; null if it isn't a Shopify shop address. */
export function cleanShopifyDomain(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const d = v.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  return /^[a-z0-9][a-z0-9-]{0,60}\.myshopify\.com$/.test(d) ? d : null;
}

