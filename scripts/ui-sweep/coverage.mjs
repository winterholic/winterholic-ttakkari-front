// Static coverage audit: a route is scheduled, not proven to render or work.
import { readFileSync } from "node:fs";
import { CI_LAYOUT_ROUTES } from "./ci-routes.mjs";
const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const app = read("../../src/App.tsx");
const sweep = read("./run.sh");
const registry = read("../../src/shell/features.ts");
const baseline = JSON.parse(read("./coverage-baseline.json"));
const declared = [...app.matchAll(/<Route\s+path="(\/[^"]*)"/g)].map((m) => m[1]);
const routeList = sweep.match(/ROUTES="\$\{ROUTES:-([^}]+)\}"/)?.[1];
if (!declared.length || !routeList) throw new Error("Route inventory parser no longer matches App.tsx / run.sh");
const cases = [...new Set([...routeList.split(","), ...CI_LAYOUT_ROUTES])];
function matchScore(pattern, route) {
  const p = pattern.split("/").slice(1);
  const a = route.split("?")[0].split("/").slice(1);
  let score = 0;
  for (let i = 0; i < p.length; i++) {
    if (p[i] === "*") return score;
    if (!a[i]) return -1;
    if (p[i].startsWith(":")) score += 1;
    else if (p[i] === a[i]) score += 10;
    else return -1;
  }
  return a.length === p.length ? score + 1000 : -1;
}
const covered = new Set();
const unknown = [];
for (const route of cases) {
  // Prefer static paths over parameter routes, and exact paths over wildcard routes.
  const ranked = declared.map((p) => [p, matchScore(p, route)]).filter((x) => x[1] >= 0).sort((a, b) => b[1] - a[1]);
  if (ranked.length) covered.add(ranked[0][0]);
  else unknown.push(route);
}
const missing = declared.filter((p) => !covered.has(p)).sort();
const newlyMissing = missing.filter((p) => !baseline.includes(p));
const resolved = baseline.filter((p) => !missing.includes(p));
const featurePaths = [...registry.matchAll(/\bto: "(\/[^"]*)"/g)].map((m) => m[1]);
const invalidFeatures = featurePaths.filter((p) => !declared.some((d) => matchScore(d, p) >= 0));
console.log(JSON.stringify({ declared: declared.length, scheduled: covered.size, missing, newlyMissing, resolved, unknown, invalidFeatures }, null, 2));
if (newlyMissing.length || unknown.length || invalidFeatures.length || (process.argv.includes("--strict") && missing.length)) process.exitCode = 1;
