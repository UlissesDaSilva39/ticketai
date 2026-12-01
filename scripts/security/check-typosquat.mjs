#!/usr/bin/env node
// Supply-chain checks for package.json / package-lock.json. Exits 1 on a problem.
//
// 1. Typosquatting: flags direct dependencies whose name is one typo away from a
//    popular package (e.g. "recat" vs "react", "stirpe" vs "stripe") or that use
//    common lookalike tricks (swapped "-"/"_"/".", "js" suffix games).
// 2. Lockfile sources: every package must come from the official npm registry over
//    HTTPS (no git URLs, tarballs on random hosts or plain http).
// 3. Optional (--online): asks the npm registry about each direct dependency and
//    fails if one no longer exists; warns about deprecated ones.
//
// Run: node scripts/security/check-typosquat.mjs [--online]
import { readFileSync } from "node:fs";

const pkg = JSON.parse(readFileSync("package.json", "utf8"));
const lock = JSON.parse(readFileSync("package-lock.json", "utf8"));
const deps = { ...pkg.dependencies, ...pkg.devDependencies };
const names = Object.keys(deps);

// Popular packages that attackers commonly imitate, plus everything GRID relies on.
const POPULAR = [
  "react", "react-dom", "next", "typescript", "zod", "stripe", "@stripe/stripe-js", "@supabase/supabase-js", "@supabase/ssr",
  "supabase", "prisma", "@prisma/client", "eslint", "prettier", "tailwindcss", "postcss", "autoprefixer", "lodash", "axios",
  "express", "moment", "dayjs", "date-fns", "uuid", "dotenv", "chalk", "commander", "yargs", "debug", "request", "node-fetch",
  "cross-env", "cross-spawn", "webpack", "babel-core", "@babel/core", "jest", "vitest", "mocha", "playwright", "@playwright/test",
  "puppeteer", "openai", "ai", "@ai-sdk/openai", "@ai-sdk/react", "resend", "nodemailer", "sharp", "jsonwebtoken", "bcrypt",
  "bcryptjs", "mongoose", "pg", "mysql", "redis", "ioredis", "socket.io", "classnames", "clsx", "lucide-react", "recharts",
  "qrcode", "pdfkit", "sonner", "next-themes", "react-router-dom", "tsx", "esbuild", "vite", "rollup", "colors", "coffee-script",
  "electron", "discord.js", "ethers", "web3", "jquery", "underscore", "async", "minimist", "glob", "rimraf", "semver", "ws",
  "body-parser", "cookie-parser", "cors", "helmet", "morgan", "multer", "formidable", "busboy", "@sentry/nextjs", "@upstash/redis",
  "@upstash/ratelimit", "html5-qrcode", "seatchart", "@google/generative-ai", "@types/node", "@types/react", "@types/react-dom",
  "eslint-config-next", "start-server-and-test", "@tailwindcss/postcss",
];

// Damerau-Levenshtein (counts a swap of two neighbouring letters as one typo).
function distance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  return d[a.length][b.length];
}
const norm = (s) => s.toLowerCase().replace(/[-_.]/g, "").replace(/js$/, "");

const problems = [];
const popular = new Set(POPULAR);
for (const n of names) {
  if (popular.has(n)) continue;
  for (const p of POPULAR) {
    const close = distance(n, p);
    const unscoped = (s) => s.replace(/^@[^/]+\//, "");
    const scopeSwap = n.startsWith("@") !== p.startsWith("@") && unscoped(n) === unscoped(p);
    if ((close > 0 && close <= (p.length > 6 ? 2 : 1) && n.length >= 4 && !n.startsWith(p + "-") && !p.startsWith(n + "-")) || (norm(n) === norm(p) && n !== p) || scopeSwap) {
      problems.push(`Possible typosquat: "${n}" looks like the popular package "${p}". Check you meant to install it.`);
      break;
    }
  }
}

// Known-safe names that are legitimately close to another popular package.
const ALLOW = new Set(["prisma", "@prisma/client", "supabase", "ai", "tsx", "pdfkit", "qrcode", "@types/qrcode", "@types/pdfkit", "@types/minimatch", "next-themes", "sonner", "@ai-sdk/zai", "seatchart"]);
const filtered = problems.filter((m) => !ALLOW.has(m.match(/"([^"]+)"/)[1]));

// Lockfile: only the official registry, only HTTPS.
for (const [path, info] of Object.entries(lock.packages ?? {})) {
  if (!path || info.link) continue;
  const r = info.resolved;
  if (r && !r.startsWith("https://registry.npmjs.org/")) filtered.push(`Untrusted source for ${path.replace(/^.*node_modules\//, "")}: ${r}`);
  if (r && !info.integrity) filtered.push(`No integrity hash for ${path.replace(/^.*node_modules\//, "")} (can't prove the download wasn't changed)`);
}

// Optional online check (warnings only): packages npm marks as deprecated.
if (process.argv.includes("--online")) {
  await Promise.all(
    names.map(async (n) => {
      try {
        const r = await fetch(`https://registry.npmjs.org/${n.replace("/", "%2F")}`, { headers: { accept: "application/vnd.npm.install-v1+json" } });
        if (!r.ok) return filtered.push(`"${n}" was not found on npm (removed, renamed or private?)`);
        const meta = await r.json();
        const latest = meta["dist-tags"]?.latest;
        if (latest && meta.versions?.[latest]?.deprecated) console.warn(`! "${n}" is deprecated: ${meta.versions[latest].deprecated}`);
      } catch {
        /* offline: skip */
      }
    })
  );
}

if (filtered.length) {
  console.error(filtered.map((m) => "✗ " + m).join("\n"));
  console.error(`\n${filtered.length} supply-chain problem(s) found.`);
  process.exit(1);
}
console.log(`✓ ${names.length} dependencies checked: no typosquats, all packages come from registry.npmjs.org over HTTPS.`);
