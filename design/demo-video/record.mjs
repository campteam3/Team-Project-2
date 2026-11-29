// 시연 영상용 화면 촬영 (차명근). 배포된 서비스를 휴대폰 크기로 열어 흐름을 따라 누르고, 화면을 그대로 영상으로 남깁니다.
//
//   node design/demo-video/record.mjs <장면 이름> [--dry]
//
// - 장면은 scenes.mjs 에 있습니다. 장면마다 다른 사람(다른 브라우저 저장소)으로 엽니다.
// - 누른 자리에 동그란 표시가 잠깐 뜹니다(영상에서 어디를 눌렀는지 보이게).
// - 등장하는 이름 · ID · 메시지는 모두 지어낸 것이고, 비밀번호 칸은 화면에서 가려집니다.
// - playwright-core 는 package.json 에 넣지 않았습니다. 다시 찍을 때: npm i --no-save playwright-core
// - 찍으면서 만든 스노우볼은 DB 에서 지웁니다 (ID 는 scenes.mjs 의 ACCOUNTS).
import { chromium } from "playwright-core";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { SCENES } from "./scenes.mjs";

const BASE = process.env.DEMO_BASE ?? "https://snowglobe-rolling-paper.vercel.app";
const ROOT = path.resolve(import.meta.dirname);
const name = process.argv[2];
const dry = process.argv.includes("--dry");
const scene = SCENES[name];
if (!scene) throw new Error(`장면 이름을 주세요: ${Object.keys(SCENES).join(", ")}`);

const VIEW = { width: 390, height: 844 };
const stateFile = (who) => path.join(ROOT, "raw", `state-${who}.json`);
fs.mkdirSync(path.join(ROOT, "raw"), { recursive: true });

const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--ignore-gpu-blocklist", "--enable-gpu", "--use-angle=d3d11", "--autoplay-policy=user-gesture-required"],
});
const context = await browser.newContext({
  viewport: VIEW,
  deviceScaleFactor: 2,
  locale: "ko-KR",
  isMobile: true,
  hasTouch: true,
  permissions: ["clipboard-read", "clipboard-write"],
  storageState: scene.who && fs.existsSync(stateFile(scene.who)) ? stateFile(scene.who) : undefined,
});
// 누른 자리 표시
await context.addInitScript(() => {
  const show = (x, y) => {
    const dot = document.createElement("div");
    dot.style.cssText = `position:fixed;left:${x - 22}px;top:${y - 22}px;width:44px;height:44px;border-radius:50%;background:rgba(255,255,255,.45);border:2px solid rgba(255,255,255,.95);box-shadow:0 0 0 1px rgba(0,0,0,.25);pointer-events:none;z-index:2147483647;transition:transform .45s ease-out,opacity .45s ease-out;`;
    document.documentElement.appendChild(dot);
    requestAnimationFrame(() => {
      dot.style.transform = "scale(1.7)";
      dot.style.opacity = "0";
    });
    setTimeout(() => dot.remove(), 600);
  };
  window.addEventListener("pointerdown", (e) => show(e.clientX, e.clientY), true);
});
const page = await context.newPage();
const cdp = await context.newCDPSession(page);

// 화면을 프레임으로 받습니다
const frames = [];
const framesDir = path.join(ROOT, "raw", `${name}-frames`);
fs.rmSync(framesDir, { recursive: true, force: true });
fs.mkdirSync(framesDir, { recursive: true });
let recording = false;
// 배속: 글자를 입력하는 구간은 2배속, 나머지는 1.5배속으로 만듭니다 (입력 구간의 시작 · 끝 시각을 적어 둠)
const SPEED = { typing: 2, rest: 1.5 };
const typing = [];
const now = () => Date.now() / 1000;
cdp.on("Page.screencastFrame", ({ data, metadata, sessionId }) => {
  cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
  if (!recording) return;
  const file = path.join(framesDir, `${String(frames.length).padStart(5, "0")}.jpg`);
  fs.writeFileSync(file, Buffer.from(data, "base64"));
  frames.push({ file, t: metadata.timestamp });
});

const wait = (ms) => page.waitForTimeout(ms);
const visible = (locator) => locator.filter({ visible: true });
const api = {
  page,
  wait,
  base: BASE,
  async go(url, settle = 2500) {
    await page.goto(BASE + url, { waitUntil: "load" });
    await wait(settle);
  },
  // 글자가 보이는 버튼 · 링크를 누릅니다 (같은 글자가 여럿이면 마지막 것: 휴대폰용 배치가 뒤에 있음)
  async tap(text, { exact = true, which = "last", after = 900 } = {}) {
    const found = visible(page.getByRole("button", { name: text, exact }).or(page.getByRole("link", { name: text, exact })));
    const target = which === "first" ? found.first() : found.last();
    await target.waitFor({ state: "visible", timeout: 20000 });
    await target.tap();
    await wait(after);
  },
  async type(placeholder, text, { after = 500, delay = 90 } = {}) {
    const input = visible(page.getByPlaceholder(placeholder)).last();
    await input.waitFor({ state: "visible", timeout: 20000 });
    const from = now();
    await input.tap();
    await wait(250);
    for (const ch of text) {
      await page.keyboard.insertText(ch);
      await wait(delay);
    }
    typing.push({ from, to: now() + 0.25 });
    await wait(after);
  },
  async blur() {
    await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
    await wait(500);
  },
  async seeText(text, timeout = 30000) {
    await visible(page.getByText(text)).first().waitFor({ state: "visible", timeout });
  },
  // 3D 장면이 그려질 때까지 기다립니다 (불러오는 중 글자가 사라질 때까지)
  async ready(extra = 1500) {
    await page.waitForFunction(() => !!document.querySelector("canvas"), null, { timeout: 60000 }).catch(() => {});
    await page
      .waitForFunction(() => ![...document.querySelectorAll("p,span,div")].some((e) => e.children.length === 0 && e.textContent.includes("불러오고 있어요") && e.getClientRects().length && getComputedStyle(e).opacity !== "0"), null, { timeout: 60000 })
      .catch(() => {});
    await wait(extra);
  },
  async dump(label = "") {
    const items = await page.evaluate(() =>
      [...document.querySelectorAll("button,a,input,textarea")]
        .filter((e) => e.getBoundingClientRect().width > 0)
        .map((e) => `${e.tagName.toLowerCase()}:${e.getAttribute("aria-label") || e.placeholder || e.textContent.trim().slice(0, 30)}`),
    );
    const text = await page.evaluate(() => (document.querySelector("main")?.innerText ?? "").replace(/\n+/g, " | ").slice(0, 300));
    console.log(`[${label}] ${page.url().replace(BASE, "")}\n  ${text}\n  ${items.join(" · ")}`);
  },
  async shot(label) {
    await page.screenshot({ path: path.join(ROOT, "raw", `${name}-${label}.jpg`), quality: 70, type: "jpeg" });
  },
  start: async () => {
    recording = true;
    await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, everyNthFrame: 1 });
  },
  stop: async () => {
    recording = false;
    await cdp.send("Page.stopScreencast").catch(() => {});
  },
  data: {},
};

const shared = path.join(ROOT, "raw", "shared.json");
api.data = fs.existsSync(shared) ? JSON.parse(fs.readFileSync(shared, "utf8")) : {};

let failed = null;
try {
  await scene.run(api);
} catch (error) {
  failed = error;
  await api.dump("실패한 자리").catch(() => {});
  await api.shot("fail").catch(() => {});
}
await api.stop();
fs.writeFileSync(shared, JSON.stringify(api.data, null, 2));
if (scene.who) await context.storageState({ path: stateFile(scene.who) });
await browser.close();
if (failed) throw failed;

// 프레임 → mp4 (프레임마다 실제 간격을 지켜 30fps 로)
if (!dry && frames.length > 1) {
  const list = frames.map((f, i) => `file '${f.file.replace(/\\/g, "/")}'\nduration ${Math.max(0.001, (frames[i + 1]?.t ?? f.t + 0.04) - f.t).toFixed(4)}`).join("\n");
  const listFile = path.join(framesDir, "list.txt");
  fs.writeFileSync(listFile, `${list}\nfile '${frames.at(-1).file.replace(/\\/g, "/")}'\n`);
  const original = path.join(ROOT, "raw", `${name}-1x.mp4`);
  const out = path.join(ROOT, "raw", `${name}.mp4`);
  const r = spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", listFile, "-vf", "fps=60,scale=780:-2:flags=lanczos", "-c:v", "libx264", "-crf", "14", "-preset", "fast", "-pix_fmt", "yuv420p", original], { stdio: "inherit" });
  if (r.status !== 0) throw new Error("ffmpeg 실패");
  const seconds = frames.at(-1).t - frames[0].t;

  // 구간별 배속: 입력 구간은 2배속, 나머지는 1.5배속
  const t0 = frames[0].t;
  const fast = typing.map(({ from, to }) => ({ from: Math.max(0, from - t0), to: Math.min(seconds, to - t0) })).filter((m) => m.to > m.from);
  const parts = [];
  let cursor = 0;
  for (const m of fast) {
    if (m.from > cursor + 0.05) parts.push({ from: cursor, to: m.from, speed: SPEED.rest });
    parts.push({ from: Math.max(cursor, m.from), to: m.to, speed: SPEED.typing });
    cursor = m.to;
  }
  if (seconds > cursor + 0.05) parts.push({ from: cursor, to: seconds, speed: SPEED.rest });
  const graph =
    parts.map((p, i) => `[0:v]trim=start=${p.from.toFixed(3)}:end=${p.to.toFixed(3)},setpts=(PTS-STARTPTS)/${p.speed}[v${i}]`).join(";") +
    `;${parts.map((_, i) => `[v${i}]`).join("")}concat=n=${parts.length}:v=1:a=0,fps=30[out]`;
  const r2 = spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-i", original, "-filter_complex", graph, "-map", "[out]", "-c:v", "libx264", "-crf", "17", "-preset", "medium", "-pix_fmt", "yuv420p", out], { stdio: "inherit" });
  if (r2.status !== 0) throw new Error("ffmpeg 배속 실패");
  const after = parts.reduce((sum, p) => sum + (p.to - p.from) / p.speed, 0);
  console.log(`${name}: 프레임 ${frames.length}장, 원본 ${seconds.toFixed(1)}초 → 배속 뒤 ${after.toFixed(1)}초 (입력 구간 ${fast.length}곳 2배속) → ${path.relative(process.cwd(), out)}`);
  fs.rmSync(framesDir, { recursive: true, force: true });
}
