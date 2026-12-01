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

// One npm audit --json report, read into what update.sh needs to decide.
export function verdict(report, shipped) {
  const counts = report?.metadata?.vulnerabilities;
  if (!counts) return { act: "unknown", serious: [] };
  const serious = Object.entries(report.vulnerabilities ?? {})
    .filter(([, v]) => SERIOUS.includes(v.severity))
    .map(([name, v]) => `${name} (${v.severity})`);
  if (serious.length === 0) return { act: "clean", serious };
  return { act: shipped ? "stop" : "warn", serious };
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
    const { act, serious } = verdict(audit(set.dir, set.shipped), set.shipped);
    if (act === "clean") console.log(`audit ${set.name}: no serious holes`);
    if (act === "unknown") console.log(`audit ${set.name}: npm did not answer, not checked this time`);
    if (act === "warn") console.log(`audit ${set.name}: ${serious.join(", ")} (build tools only, the site is not affected; fix soon)`);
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
