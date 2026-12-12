import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import pwa from "./src/vendor/ttakkari/pwa.json" with { type: "json" };


// 운영 빌드는 공유 묶음 CSS 를 링크 순서 앞쪽에 둔다. 디자인 시스템 묶음(ds)이 뒤에 오면 같은 우선순위의 화면 재정의가 개발 서버와 반대로 무시되므로 맨 앞으로 옮긴다.
const designSystemCssFirst = {
  name: "design-system-css-first",
  enforce: "post" as const,
  transformIndexHtml: {
    order: "post" as const,
    handler(html: string) {
      const link = html.match(/\s*<link rel="stylesheet"[^>]*\/assets\/ds-[^"]+\.css"[^>]*>/);
      const first = html.search(/<link rel="stylesheet"/);
      if (!link || first < 0) return html;
      const without = html.replace(link[0], "");
      const at = without.search(/<link rel="stylesheet"/);
      return without.slice(0, at) + link[0].trim() + "\n    " + without.slice(at);
    },
  },
};

export default defineConfig({
  // Local validation can explicitly avoid reading any .env files. Vercel uses its injected environment.
  envDir: process.env.TTAKKARI_NO_ENV_FILE ? false : undefined,
  // Local content UI verification can keep /api same-origin and use a real or isolated API.
  // Production continues to use Vercel's injected VITE_API_BASE and never this dev proxy.
  server: {
    proxy: {
      "/api": {
        target: process.env.VITE_API_PROXY_TARGET ?? "http://127.0.0.1:8787",
        changeOrigin: true,
        secure: false,
      },
    },
  },
  build: {
    rolldownOptions: {
      output: {
        // 배포가 잦아 앱 코드 해시가 매번 바뀐다. 거의 안 바뀌는 라이브러리를 따로 빼 두면 배포 때마다 다시 받는 양이 준다(서비스워커 precache 도 파일 단위다).
        codeSplitting: {
          groups: [
            // 디자인 시스템 CSS 를 따로 묶어 다른 CSS 보다 먼저 링크되게 한다(src/ds.ts 참고).
            { name: "ds", test: /src[\\/](ds\.ts|vendor[\\/]ttakkari[\\/][^\\/]+\.css)$/, priority: 40 },
            { name: "vendor-react", test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/, priority: 30 },
            { name: "vendor-router", test: /node_modules[\\/](react-router|@remix-run)[\\/]/, priority: 20 },
            { name: "vendor-query", test: /node_modules[\\/]@tanstack[\\/]/, priority: 20 },
          ],
        },
      },
    },
  },
  plugins: [
    react(),
    designSystemCssFirst,
    VitePWA({
      registerType: "autoUpdate",
      // 등록은 src/pwaUpdate.ts 가 한다. 기본 registerSW.js 는 load 때 한 번 등록만 해서, 홈 화면 앱이 백그라운드에서 돌아와도 새 버전을 안 찾는다.
      injectRegister: false,
      manifest: {
        // 이름·색·아이콘은 디자인 시스템 dist/pwa.json 이 정본이다(docs/19 §6).
        name: pwa.name,
        short_name: pwa.short_name,
        theme_color: pwa.theme_color,
        background_color: pwa.background_color,
        lang: "ko",
        display: "standalone",
        start_url: "/chat",
        icons: pwa.icons,
      },
      workbox: {
        // injectRegister:false 에서는 registerType:autoUpdate 가 이 옵션을 자동 설정하지 않는다.
        skipWaiting: true,
        clientsClaim: true,
        // 푸시 수신·알림 클릭 처리는 생성되는 SW 에 이 파일을 끼워 넣어 쓴다.
        importScripts: ["/push-sw.js"],
        // 셸·CSS·아이콘은 precache. 결과물 원본은 캐시하지 않는다(민감 자료가 기기에 남는다).
        globPatterns: ["**/*.{js,css,html,svg,ico}", "brand/{app-icon-512,app-icon-maskable-512,apple-touch-icon-180}.png"],
        // 뷰어의 무거운 렌더러(pdf.js·SheetJS)는 쓸 때만 네트워크로 받는다. precache 한도(2MiB)를 넘으면 빌드가 실패한다.
        // CodeView 는 7KB 라 precache 한다. 빼 두면 배포 직후 옛 페이지가 사라진 청크를 불러 코드 뷰어가 깨진다.
        // xlsx 청크는 SheetView 와 WBS 내보내기가 같이 쓰는데, 내보낼 때만 받으면 되니 같이 뺀다.
        globIgnores: ["**/PdfView-*.js", "**/SheetView-*.js", "**/xlsx-*.js"],
        // API 는 인증·실시간 데이터라 서비스워커가 절대 캐시하지 않는다.
        navigateFallbackDenylist: [/^\/api\//, /^\/share\//],
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.startsWith("/api/") || url.port === "8787",
            handler: "NetworkOnly",
          },
          {
            // Pretendard·JetBrains Mono: 오프라인에서도 글꼴이 같아야 한다(docs/19 §1).
            urlPattern: ({ url }) => url.hostname === "cdn.jsdelivr.net",
            handler: "CacheFirst",
            options: {
              cacheName: "tk-fonts",
              cacheableResponse: { statuses: [0, 200] },
              expiration: { maxEntries: 60, maxAgeSeconds: 60 * 60 * 24 * 365 },
            },
          },
        ],
      },
    }),
  ],
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.{ts,tsx}"],
    // HTML 내보내기가 CSS 원문(?raw)을 인라인하므로 테스트에서도 빈 문자열이 아니라 실제 CSS를 돌려받는다.
    css: { include: [/\?raw$/] },
  },
});
