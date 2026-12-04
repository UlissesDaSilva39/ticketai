import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanShopifyDomain } from "../../lib/security/inputs";
import { bearerMatches } from "../../lib/security/route-guard";
import { qrSignature, qrSignatureOk, qrImageUrl } from "../../lib/tickets/qr";

test("shopify address must be a real *.myshopify.com shop", () => {
  assert.equal(cleanShopifyDomain("https://Maya-Merch.myshopify.com/"), "maya-merch.myshopify.com");
  assert.equal(cleanShopifyDomain("evil.com"), null);
  assert.equal(cleanShopifyDomain("evil.com/x.myshopify.com"), null);
  assert.equal(cleanShopifyDomain("javascript:alert(1)"), null);
  assert.equal(cleanShopifyDomain(42), null);
});
test("scheduled-job secret only in the header, exact match", () => {
  const r = (h?: string) => new Request("http://x/api/cron?secret=s3cret", { headers: h ? { authorization: h } : {} });
  assert.equal(bearerMatches(r("Bearer s3cret"), "s3cret"), true);
  assert.equal(bearerMatches(r(), "s3cret"), false);
  assert.equal(bearerMatches(r("Bearer s3cre"), "s3cret"), false);
  assert.equal(bearerMatches(r("Bearer s3cret"), undefined), false);
});
test("ticket QR images are only drawn for codes GRID signed", () => {
  const sig = qrSignature("abc-123");
  assert.equal(qrSignatureOk("abc-123", sig), true);
  assert.equal(qrSignatureOk("abc-124", sig), false);
  assert.equal(qrSignatureOk("abc-123", "x"), false);
  assert.ok(!qrImageUrl("abc-123").includes("qrserver"));
});
