"use client";
// Test samples for .semgrep.yml — `ruleid:` marks a line that MUST be flagged,
// `ok:` a line that must NOT be. Run: semgrep --test --config .semgrep.yml tests/security/semgrep
// ruleid: grid-admin-client-in-client-component
import { createAdminClient } from "@/lib/supabase/admin";

export function Bad({ html }: { html: string }) {
  // ruleid: grid-server-secret-in-client-component
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  // ok: grid-server-secret-in-client-component
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  // ruleid: grid-next-public-secret-name
  const leak = process.env.NEXT_PUBLIC_STRIPE_SECRET_KEY;
  // ok: grid-next-public-secret-name
  const pub = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  // ruleid: grid-no-eval
  eval(html);
  // ruleid: grid-no-new-function
  const f = new Function("return 1");
  // ruleid: grid-string-timer
  setTimeout("alert(1)", 10);
  console.log(key, url, leak, pub, f, createAdminClient);
  // ruleid: grid-dangerously-set-inner-html
  return <div dangerouslySetInnerHTML={{ __html: html }} />;
}

export function Parent({ session }: { session: { access_token: string } }) {
  // ruleid: grid-token-prop-to-client
  return <Bad accessToken={session.access_token} html="" />;
}
