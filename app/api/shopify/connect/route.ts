import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { signedInUser, tooMany } from "@/lib/security/route-guard";
import { cleanShopifyDomain } from "@/lib/security/inputs";

export const dynamic = "force-dynamic";

// POST /api/shopify/connect { shopifyDomain } : connect (or, with an empty value, disconnect)
// the logged-in member's own Shopify shop. The shop is always saved on the caller's own
// profile; any other account named in the request is ignored.
export async function POST(req: NextRequest) {
  const user = await signedInUser();
  if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const limited = await tooMany(req, "shopify-connect", 20, 60 * 60 * 1000, user.id);
  if (limited) return limited;
  const body = await req.json().catch(() => ({}));
  const raw = typeof body.shopifyDomain === "string" ? body.shopifyDomain.trim() : "";
  const domain = raw ? cleanShopifyDomain(raw) : null;
  if (raw && !domain) return NextResponse.json({ error: "Enter your shop address, like your-store.myshopify.com" }, { status: 400 });
  const { error } = await createAdminClient().from("profiles").update({ shopify_domain: domain }).eq("id", user.id);
  if (error) {
    console.error("[shopify/connect]", error.message);
    return NextResponse.json({ error: "Failed to save" }, { status: 500 });
  }
  return NextResponse.json({ success: true, shopifyDomain: domain ?? undefined });
}
