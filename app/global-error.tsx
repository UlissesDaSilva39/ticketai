"use client";

// Last-resort error screen, used when the root layout itself crashes.
// Shows a friendly message only: no error text, stack trace or database details.
// The full error is logged in the browser console for debugging and, on the
// server, in Vercel's logs (and Sentry once configured).
import { useEffect } from "react";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="en">
      <body style={{ margin: 0, fontFamily: "system-ui, sans-serif", background: "#f4f2ee", color: "#111" }}>
        <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24, textAlign: "center" }}>
          <div>
            <h1 style={{ fontSize: 24, margin: 0 }}>Something went wrong</h1>
            <p style={{ color: "#555" }}>An unexpected error occurred. Please try again.</p>
            {error.digest && <p style={{ color: "#888", fontSize: 12 }}>Reference: {error.digest}</p>}
            <button type="button" onClick={reset} style={{ marginTop: 12, padding: "10px 18px", borderRadius: 8, border: 0, background: "#047857", color: "#fff", fontWeight: 600, cursor: "pointer" }}>
              Try again
            </button>
          </div>
        </main>
      </body>
    </html>
  );
}
