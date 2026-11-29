import { defineConfig } from "@apps-in-toss/web-framework/config";

// 앱인토스(토스 앱 안의 미니앱) 번들 설정. 번들은 npm run build:ait 로 만듭니다 (scripts/build-ait.mjs).
// appName 은 앱인토스 콘솔에 등록한 앱 이름과 같아야 올릴 수 있습니다.
export default defineConfig({
  appName: "skku",
  navigationBar: {
    withBackButton: true,
    withHomeButton: false,
  },
  webView: {
    allowsInlineMediaPlayback: true, // 배경 음악 · 3D 화면이 전체 화면 플레이어로 넘어가지 않게
    bounces: false,
    pullToRefreshEnabled: false, // 스노우볼을 아래로 돌리다가 새로 고침이 되지 않게
    overScrollMode: "never",
  },
  permissions: [{ name: "clipboard", access: "write" }], // 링크 복사
  webBundleDir: "out", // next build (output: "export") 가 만드는 폴더
});
