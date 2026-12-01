// Proves the .semgrep.yml rules work: every line marked `// ruleid: <id>` in
// tests/security/semgrep must be flagged by that rule on the next line, and
// lines marked `// ok: <id>` must not be. Exits 1 on any mismatch.
// Run: node scripts/security/semgrep-selftest.mjs   (needs `semgrep` installed)
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const dir = "tests/security/semgrep";
const out = execFileSync("semgrep", ["scan", "--config", ".semgrep.yml", "--metrics=off", "--json", "--quiet", "--no-git-ignore", dir], { encoding: "utf8", maxBuffer: 64 << 20 });
const found = new Set(JSON.parse(out).results.map((r) => `${r.path}:${r.start.line}:${r.check_id.split(".").pop()}`));

let fails = 0;
for (const f of readdirSync(dir)) {
  const path = join(dir, f);
  readFileSync(path, "utf8").split("\n").forEach((line, i) => {
    const m = line.match(/\/\/\s*(ruleid|ok):\s*([\w-]+)/);
    if (!m) return;
    // The annotation applies to the next line that has code.
    const target = i + 2;
    const hit = found.has(`${path}:${target}:${m[2]}`);
    if ((m[1] === "ruleid") !== hit) {
      fails++;
      console.log(`FAIL ${path}:${target} expected ${m[1] === "ruleid" ? "a" : "no"} ${m[2]} finding`);
    } else console.log(`ok   ${path}:${target} ${m[1]} ${m[2]}`);
  });
}
console.log(fails ? `\n${fails} rule check(s) failed` : "\nAll Semgrep rules behave as expected");
process.exit(fails ? 1 : 0);
