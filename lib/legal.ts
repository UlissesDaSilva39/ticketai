// Version of the Terms of Service and Privacy Policy members agree to at sign-up.
// Bump it when either document changes in a way members must accept again.
// 2026-11-30: full Terms, Privacy Policy and new Cookie Policy.
export const TERMS_VERSION = "2026-11-30";

/** What we store on the account when someone agrees (in auth user metadata). */
export function consentRecord(marketing: boolean) {
  return { terms_accepted_at: new Date().toISOString(), terms_version: TERMS_VERSION, marketing_opt_in: marketing, marketing_opt_in_at: marketing ? new Date().toISOString() : null };
}
