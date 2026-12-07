/** @type {import('next').NextConfig} */

// Security headers for API responses. Pages get their headers (including the
// full Content-Security-Policy that allows only GRID itself, Supabase and Stripe)
// from proxy.ts, which runs on every page request; API routes skip proxy.ts, so
// they get a locked-down set here. Keep the two in sync.
const apiSecurityHeaders = [
  // API responses are JSON, never pages: nothing may run or be framed.
  { key: "Content-Security-Policy", value: "default-src 'none'; frame-ancestors 'none'; base-uri 'none'" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "Cross-Origin-Resource-Policy", value: "same-site" },
];

const nextConfig = {
  outputFileTracingRoot: process.cwd(),
  reactStrictMode: true,
  // Never publish source maps: they would let anyone read the original source code.
  productionBrowserSourceMaps: false,
  // Don't advertise the framework in an "X-Powered-By: Next.js" header.
  poweredByHeader: false,
  // Production builds drop debug console.log/info/debug lines (they can leak data into
  // browser consoles and logs); errors and warnings are kept for monitoring.
  compiler: { removeConsole: process.env.NODE_ENV === "production" ? { exclude: ["error", "warn"] } : false },
  async headers() {
    return [{ source: "/api/:path*", headers: apiSecurityHeaders }];
  },
  // GRID Link: grid.../@username shows the member's link-in-bio page.
  async rewrites() {
    return [{ source: "/@:username", destination: "/link/:username" }];
  },
};

export const gridRedirects = async () => [
  { source: "/home",       destination: "/",          permanent: false },
  { source: "/social",     destination: "/network",   permanent: false },
  { source: "/industry",   destination: "/business",  permanent: false },
  { source: "/shop",       destination: "/business",  permanent: false },
  { source: "/advertise",  destination: "/business",  permanent: false },
  { source: "/royalties",  destination: "/my-grid",   permanent: false },
];

export default nextConfig;
