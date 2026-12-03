"use client";
import { usePathname } from "next/navigation";
import CoinsReturn from "@/components/coins/CoinsReturn";
import Navbar from "@/components/nav/Navbar";
import GuestNav from "@/components/nav/GuestNav";
import GuideAssistant from "@/components/guide/GuideAssistant";
import { useMe } from "@/lib/hooks/useMe";

// Pages with their own full-screen design and no top bar: landing and the account screens.
const BARE_ROUTES = ["/", "/login", "/signup", "/forgot-password", "/reset-password"];

export function ClientLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { me, loading } = useMe();

  const bare = BARE_ROUTES.includes(pathname) || pathname.startsWith("/auth/");
  // A member's GRID Link page (/@username) is their space: no GRID help bubble on it.
  const linkPage = /^\/(@|link\/)[^/]+$/.test(pathname);

  // Members get the full app menu; logged-out visitors (only ever on public
  // pages, see lib/access.ts) get a simple Log in / Sign up bar.
  let topBar: React.ReactNode = null;
  if (!bare) topBar = me ? <Navbar /> : loading ? <div className="h-14 border-b border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-950" aria-hidden="true" /> : <GuestNav />;

  return (
    <>
      {topBar}
      {children}
      {/* Remi: guide + GRID Support for members; support only for visitors (prospects). */}
      {!bare && !linkPage && !loading && <GuideAssistant guest={!me} />}
      {me && <CoinsReturn />}
    </>
  );
}
