# GRID performance tests (load and spike)

Only **GET** requests are sent: nothing is created, changed or paid for.

| Command | What it does |
|---|---|
| `npm run perf:smoke` | 5 users for 10 s: a quick check that everything answers |
| `npm run perf:load` | Warm-up (10 users, 15 s), then **50 users for 2 minutes** |
| `npm run perf:spike` | 10 users (20 s), then a **jump to 200 users for 30 s**, then back to 10 (recovery, 30 s) |

Pages tested (share of users): Landing 10%, Plans 5%, public EPK 10%, and, when signed in, Home feed page 20%, Feed API 25%, Profile 10%, Promote 10%, Reviewers API 10%.

## Settings

| Variable | Meaning |
|---|---|
| `BASE_URL` | Where to test. Default `http://localhost:3000`. Prefer a **Vercel preview URL**. |
| `AUTH_COOKIE` | Optional `Cookie` header of a signed-in **test account** (copy it from your browser's DevTools → Network → any request → Request headers → `cookie`). Without it, only public pages are tested. Never use a real member's cookie, and never commit it. |
| `USERNAME` | A public profile to test `/u/<name>` and `/epk/<name>` (use someone else's, not the signed-in account). Default `demo`. |
| `LOAD_USERS`, `LOAD_SECONDS`, `SPIKE_BASE`, `SPIKE_PEAK`, `SPIKE_SECONDS` | Change the sizes. |

Example:

```bash
BASE_URL=https://<your-preview>.vercel.app USERNAME=demo npm run perf:load
```

## Pass marks

- 97.5% of requests answer in under **1.5 seconds**
- Fewer than **1%** errors (timeouts, 4xx/5xx, redirects)
- Spike only: after the spike, speed returns to normal (within 2× of the baseline)

Results print as tables and are saved to `tests/perf/results/` (not committed).

## Before testing the live site

- It uses real Vercel and Supabase capacity. On the free plans a big test can use up monthly limits or slow the site for real members. Start with `perf:smoke`, test at a quiet time, and prefer a preview deployment.
- Vercel's Firewall may block heavy traffic from one computer. That's the protection working.
- Writes (POST/PUT/DELETE) are limited to 300 per minute per IP by GRID's own security rules. These tests don't send writes.
