"use client";

// Shows its children only to visitors who are NOT logged in (e.g. "Sign up" and
// "Log in" links). Hidden until the check finishes, so logged-in members never
// see a flash of the links. The check reads the session saved in this browser:
// no network request.
import { useEffect, useState, type ReactNode } from "react";
import { createClient } from "@/lib/supabase/client";

export default function GuestOnly({ children }: { children: ReactNode }) {
  const [guest, setGuest] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    let live = true;
    supabase.auth.getSession().then(({ data }) => live && setGuest(!data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => setGuest(!session));
    return () => {
      live = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  return guest ? <>{children}</> : null;
}
