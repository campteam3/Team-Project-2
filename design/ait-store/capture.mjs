// 앱인토스 등록용 화면 캡처. node capture.mjs <출력 폴더> [이름 일부]
import { chromium } from "playwright-core";
import sharp from "sharp";
import path from "node:path";
import fs from "node:fs";

const BASE = "http://localhost:3001";
const OUT = process.argv[2];
const ONLY = process.argv[3];
fs.mkdirSync(OUT, { recursive: true });

const NICK = "지수";
const at = "2026-11-25T00:00:00Z";
const RED = "#C8363D", GOLD = "#F2C46D", WHITE = "#F5F1EA", BLUE = "#8FB8E8", GREEN = "#3C8E63", PINK = "#E58FA8";
// 가짜 이름 · 가짜 메시지 (실제 사람의 글이 아님)
const ORNAMENTS = [
  ["하늘", "올 한 해 정말 고생 많았어! 네 덕분에 많이 웃었어. 내년에도 같이 달리자.", "star", GOLD],
  ["바다", "덕분에 수업이 훨씬 재미있었어. 고마워.", "ball", RED],
  ["구름", "메리 크리스마스!", "cane", WHITE],
  ["노을", "따뜻한 연말 보내. 새해에 꼭 보자.", "heart", PINK],
  ["별", "늘 응원해.", "gift", GREEN],
  ["숲", "올해도 고마웠어.", "ball", BLUE],
  ["달", "행복한 크리스마스 보내!", "star", RED],
  ["강", "내년에도 잘 부탁해.", "cane", GOLD],
  ["봄", "건강하게 지내자.", "heart", RED],
  ["솔", "네가 있어 든든했어.", "gift", PINK],
  ["눈", "연말 잘 보내!", "ball", GOLD],
  ["빛", "항상 고마워.", "star", BLUE],
  ["샘", "좋은 일만 가득하길.", "gift", RED],
  ["들", "메리 크리스마스 :)", "heart", GOLD],
].map(([sender_name, message, shape, color], i) => ({ id: `s-${i}`, sender_name, message, shape, color, position: null, created_at: at }));
const GLOBE = { nickname: NICK, title: NICK, theme: { tree: "green", prop: "both", base: "red", snow: "white", kind: "christmas" }, created_at: at };

const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--ignore-gpu-blocklist", "--enable-gpu", "--use-angle=d3d11", "--autoplay-policy=user-gesture-required"] });

async function open(viewport, scale, { owner = false } = {}) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: scale, locale: "ko-KR", isMobile: viewport.width < 600, hasTouch: viewport.width < 600 });
  await context.route("**/rest/v1/rpc/get_globe", (route) =>
    route.fulfill({ json: { ...GLOBE, ornaments: ORNAMENTS.map(({ message, ...rest }) => rest) } }));
  await context.route("**/rest/v1/rpc/get_messages", (route) => route.fulfill({ json: ORNAMENTS }));
  if (owner) await context.addInitScript((nick) => localStorage.setItem(`snowglobe:owner:${nick}`, "capture-token"), NICK);
  await context.addInitScript(() => { const add = () => { const st = document.createElement("style"); st.textContent = "nextjs-portal{display:none!important}"; document.documentElement.appendChild(st); }; if (document.documentElement) add(); else document.addEventListener("DOMContentLoaded", add); });
  return { context, page: await context.newPage() };
}

const settle = (page, ms = 7000) => page.waitForTimeout(ms);

async function save(page, name, w, h) {
  const buffer = await page.screenshot({ type: "png" });
  const file = path.join(OUT, `${name}.png`);
  await sharp(buffer).resize(w, h, { fit: "cover", position: "top" }).png().toFile(file);
  console.log("saved", file);
}

const PORTRAIT = { width: 424, height: 699 };
const P = [636, 1048];
const want = (name) => !ONLY || name.includes(ONLY);

// 예시 말풍선이 뜬 순간을 기다립니다
async function bubble(page) {
  await page.waitForFunction(() => {
    const el = [...document.querySelectorAll("span")].find((n) => n.textContent === "예시");
    if (!el) return false;
    let o = 1;
    for (let n = el; n && n !== document.body; n = n.parentElement) o *= parseFloat(getComputedStyle(n).opacity);
    return o > 0.99;
  }, null, { timeout: 30000, polling: 50 });
  await page.waitForTimeout(150);
}

// 1~3. 주제별 홈
if (want("home")) {
  const { context, page } = await open(PORTRAIT, 1.5);
  await page.goto(BASE + "/");
  await settle(page);
  await bubble(page);
  await save(page, "01-홈-크리스마스", ...P);
  for (const [label, name] of [["생일", "02-홈-생일"], ["새해", "03-홈-새해"]]) {
    await page.locator('[aria-label^="스노우볼 고르기"]').click();
    await page.locator(`[role="group"] [aria-label="${label}"]`).click();
    await settle(page, 9000);
    await bubble(page);
    await save(page, name, ...P);
  }
  await context.close();
}

// 4. 오너먼트 고르기 (크리스마스, 친구 화면)
if (want("pick")) {
  const { context, page } = await open(PORTRAIT, 1.5);
  await page.goto(`${BASE}/globe/${encodeURIComponent(NICK)}`);
  await settle(page);
  await page.getByRole("button", { name: "마음 달기" }).click();
  await settle(page, 5000);
  await save(page, "04-pick-raw", ...P);
  await context.close();
}

// 5. 스노우볼 꾸미기
if (want("customize")) {
  const { context, page } = await open(PORTRAIT, 1.5);
  await page.goto(BASE + "/new?preview=1");
  await settle(page);
  await save(page, "05-customize-raw", ...P);
  await context.close();
}

// 6. 친구 메시지 읽기 (주인 화면)
if (want("message")) {
  const { context, page } = await open(PORTRAIT, 1.5, { owner: true });
  await page.goto(`${BASE}/globe/${encodeURIComponent(NICK)}`);
  await settle(page);
  await page.getByRole("button", { name: "스노우볼 열기" }).click();
  await settle(page, 2500);
  await page.getByRole("button", { name: "안 읽은 메시지 읽기" }).click();
  await settle(page, 4000);
  if (process.env.WHEEL) { await page.mouse.move(212, 250); await page.mouse.wheel(0, Number(process.env.WHEEL)); await settle(page, 2500); }
  await save(page, "06-message-raw", ...P);
  for (let i = 1; i <= Number(process.env.MORE ?? 0); i++) {
    await page.getByRole("button", { name: "다음" }).click();
    await settle(page, 4000);
    await save(page, "06-message-next" + i, ...P);
  }
  await context.close();
}

// 가로형: 넓은 화면의 홈
if (want("wide")) {
  const { context, page } = await open({ width: 1504, height: 741 }, 1);
  await page.goto(BASE + "/");
  await settle(page);
  await bubble(page);
  await save(page, "wide-raw", 1504, 741);
  await context.close();
}

await browser.close();
