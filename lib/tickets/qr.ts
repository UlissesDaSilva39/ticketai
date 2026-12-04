// Server-only: ticket QR images drawn by GRID itself (door codes never go to another website).
import { createHmac, timingSafeEqual } from "node:crypto";
import QRCode from "qrcode";

const key = () => createHmac("sha256", process.env.QR_SIGNING_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || "grid-dev").update("grid-ticket-qr").digest();
export const qrSignature = (code: string) => createHmac("sha256", key()).update(code).digest("base64url").slice(0, 32);
export function qrSignatureOk(code: string, sig: string) {
  const a = Buffer.from(qrSignature(code)), b = Buffer.from(sig);
  return a.length === b.length && timingSafeEqual(a, b);
}
export const qrPng = (code: string, size = 300) => QRCode.toBuffer(code, { type: "png", width: size, margin: 1, errorCorrectionLevel: "M" });

const origin = () => (process.env.NEXT_PUBLIC_ROOT_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "") || process.env.NEXT_PUBLIC_APP_URL || "https://grid.org.uk").replace(/\/$/, "");
/** Image link for emails: served by GRID, and only for codes GRID signed. */
export const qrImageUrl = (code: string, size = 140) => `${origin()}/api/tickets/qr?c=${encodeURIComponent(code)}&s=${qrSignature(code)}&w=${size}`;
