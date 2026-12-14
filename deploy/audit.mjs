// Checks our packages against the public list of known holes before a deploy.
// update.sh runs it in a throwaway node container, so the server needs no Node:
//   node deploy/audit.mjs            (from the repo root)
// Exit 0: go on (clean, only build-tool findings, or npm unreachable). Exit 1: stop.
import { execFileSync } from "node:child_process";

const SERIOUS = ["high", "critical"];

// The packages that reach the site: the server's own and what the React pages bundle.
// Build and test tools (Vite, ESLint, Vitest) never reach a visitor, so they only warn.
const SETS = [
  { name: "server", dir: ".", shipped: true },
  { name: "client", dir: "client", shipped: true },
  { name: "client build tools", dir: "client", shipped: false },
];

// moorhen 1.1.2 lists request and npm as dependencies, but its browser build carries
// neither (checked in client/dist, Dec 14 2026). A hole that comes in only through it
// warns instead of stopping. moorhen 1.1.6 drops both: remove this after that upgrade.
const UNUSED_BY = "moorhen";

// The direct dependencies a package comes in through, following npm's "effects" upward.
function roots(name, all, seen = new Set()) {
  if (seen.has(name)) return [];
  seen.add(name);
  const v = all[name];
  if (!v || v.isDirect) return [name];
  return (v.effects ?? []).flatMap((up) => roots(up, all, seen));
}

// One npm audit --json report, read into what update.sh needs to decide.
export function verdict(report, shipped) {
  const counts = report?.metadata?.vulnerabilities;
  if (!counts) return { act: "unknown", serious: [] };
  const all = report.vulnerabilities ?? {};
  const label = ([name, v]) => `${name} (${v.severity})`;
  const found = Object.entries(all).filter(([, v]) => SERIOUS.includes(v.severity));
  const unused = ([name]) => {
    const r = roots(name, all);
    return name !== UNUSED_BY && r.length > 0 && r.every((d) => d === UNUSED_BY);
  };
  if (found.length === 0) return { act: "clean", serious: [] };
  if (!shipped) return { act: "warn", serious: found.map(label) };
  const real = found.filter((f) => !unused(f));
  if (real.length === 0) return { act: "warn", serious: found.map(label), via: UNUSED_BY };
  return { act: "stop", serious: real.map(label) };
}

function audit(dir, shipped) {
  const args = ["audit", "--json", ...(shipped ? ["--omit=dev"] : [])];
  try {
    return JSON.parse(execFileSync("npm", args, { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }));
  } catch (e) {
    // npm audit exits 1 when it finds anything; its report is still on stdout.
    try { return JSON.parse(e.stdout); } catch { return null; }
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  let stop = false;
  for (const set of SETS) {
    const { act, serious, via } = verdict(audit(set.dir, set.shipped), set.shipped);
    if (act === "clean") console.log(`audit ${set.name}: no serious holes`);
    if (act === "unknown") console.log(`audit ${set.name}: npm did not answer, not checked this time`);
    if (act === "warn" && via) console.log(`audit ${set.name}: ${serious.join(", ")} (only on ${via}'s list, not in the site files; fix soon)`);
    if (act === "warn" && !via) console.log(`audit ${set.name}: ${serious.join(", ")} (build tools only, the site is not affected; fix soon)`);
    if (act === "stop") {
      console.log(`audit ${set.name}: ${serious.join(", ")} reach the site`);
      stop = true;
    }
  }
  if (stop) {
    console.log("Deploy stopped, the running version is untouched. Fix with npm audit fix, test, push, run again.");
    process.exit(1);
  }
}
