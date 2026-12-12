// 운영 빌드에서 디자인 시스템 CSS 가 첫 stylesheet 인지 검사한다. 앞서는 쪽이 지는 캐스케이드라
// 페이지 CSS 가 먼저 오면 같은 specificity 의 DS 규칙이 페이지 규칙을 덮어 화면이 조용히 틀어진다(vite.config.ts 의 design-system-css-first 가 보장).
// 사용: pnpm build 뒤에 node scripts/check-css-order.mjs [dist 폴더]
import { readFileSync, existsSync } from "node:fs";
import { join, resolve } from "node:path";

const dist = resolve(process.argv[2] ?? "dist");
const indexPath = join(dist, "index.html");
if (!existsSync(indexPath)) {
  console.error(`check-css-order: ${indexPath} 가 없다. 먼저 빌드해야 한다.`);
  process.exit(2);
}
const html = readFileSync(indexPath, "utf8");
const sheets = [...html.matchAll(/<link\b[^>]*\brel="stylesheet"[^>]*>/g)].map((m) => m[0].match(/href="([^"]+)"/)?.[1]).filter(Boolean);
if (sheets.length === 0) {
  console.error("check-css-order: index.html 에 stylesheet 가 하나도 없다.");
  process.exit(1);
}
const first = sheets[0];
if (!/\/assets\/ds-[^/]+\.css$/.test(first)) {
  console.error(`check-css-order: 첫 stylesheet 가 디자인 시스템이 아니다: ${first}\n  순서: ${sheets.slice(0, 4).join(", ")}`);
  process.exit(1);
}
const css = readFileSync(join(dist, first.replace(/^\//, "")), "utf8");
if (!css.includes(".tk-button")) {
  console.error(`check-css-order: ${first} 에 디자인 시스템 규칙(.tk-button)이 없다.`);
  process.exit(1);
}
console.log(`check-css-order: 통과 (첫 stylesheet ${first}, 전체 ${sheets.length}개)`);
