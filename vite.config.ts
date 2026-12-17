import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv, type Plugin } from "vite";

const pkg = JSON.parse(readFileSync("package.json", "utf8")) as { version: string };
// 익스텐션 ID 고정용 공개 키 (manifest.key) — 압축 해제로 불러올 때(개발·운영 테스트)만 넣는다.
// 스토어 제출본(--mode store)에는 넣지 않는다: 스토어가 자기 키·ID를 정한다
const manifestKey = JSON.parse(readFileSync("manifest-key.json", "utf8")) as { key: string };

/** dist/manifest.json 만들기. 서버 주소(VITE_APP_URL)에 따라 권한·content script 대상이 바뀐다 */
function manifest(appUrl: string, mode: string): Plugin {
  const app = new URL(appUrl);
  // 매치 패턴은 포트를 쓰지 않는다 (포트 없이 쓰면 모든 포트에 맞음)
  const pattern = `${app.protocol}//${app.hostname}/*`;
  return {
    name: "e2p-manifest",
    generateBundle() {
      const m = {
        manifest_version: 3,
        // 이름·설명은 public/_locales (en 기본, ko) — 스토어가 언어별 등록정보를 받는다
        name: mode === "development" ? "E2P.AI (dev)" : "__MSG_appName__",
        short_name: "E2P.AI",
        version: pkg.version,
        description: "__MSG_appDesc__",
        default_locale: "en",
        ...(mode === "store" ? {} : { key: manifestKey.key }),
        minimum_chrome_version: "116",
        icons: { 16: "icons/icon-16.png", 32: "icons/icon-32.png", 48: "icons/icon-48.png", 128: "icons/icon-128.png" },
        action: { default_title: "E2P.AI", default_icon: { 16: "icons/icon-16.png", 32: "icons/icon-32.png" } },
        side_panel: { default_path: "sidepanel.html" },
        background: { service_worker: "background.js", type: "module" },
        permissions: ["sidePanel", "storage"],
        host_permissions: [pattern],
        content_scripts: [{ matches: [pattern], js: ["handoff.js"], run_at: "document_idle" }],
      };
      this.emitFile({ type: "asset", fileName: "manifest.json", source: JSON.stringify(m, null, 2) });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_");
  const appUrl = env.VITE_APP_URL || "https://e2pai.app";
  return {
    plugins: [react(), tailwindcss(), manifest(appUrl, mode)],
    build: {
      outDir: "dist",
      emptyOutDir: true,
      sourcemap: mode === "development",
      rollupOptions: {
        input: {
          sidepanel: resolve(import.meta.dirname, "sidepanel.html"),
          background: resolve(import.meta.dirname, "src/background.ts"),
        },
        output: {
          // 서비스 워커는 manifest에 적은 이름 그대로 (해시 없음)
          entryFileNames: (chunk) => (chunk.name === "background" ? "background.js" : "assets/[name]-[hash].js"),
        },
      },
    },
  };
});
