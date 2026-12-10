// Server-only: shared bits for the parts library and Parts wanted routes.
import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { LibraryError } from "./library-server";

export async function signedInUser(): Promise<{ id: string; email: string | null } | NextResponse> {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  return { id: user.id, email: user.email ?? null };
}

/** Turns a thrown LibraryError into a JSON error; anything else is a 500 that doesn't leak details. */
export function fail(e: unknown, where: string) {
  if (e instanceof LibraryError) return NextResponse.json({ error: e.message }, { status: e.status });
  console.error(`[${where}]`, e instanceof Error ? e.message : e);
  return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
}

export const originOf = (req: Request) => req.headers.get("origin") ?? new URL(req.url).origin;
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
