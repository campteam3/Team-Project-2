// 시연 영상의 구성 파일(HyperFrames index.html)을 만듭니다 (차명근)
//
//   node design/demo-video/build.mjs      → raw/film/index.html 과 raw/film/assets/ 를 채움
//   그 뒤 raw/film 에서: npx hyperframes check → npx hyperframes render --output ../../시연영상.mp4
//
// 촬영한 클립(raw/*.mp4, record.mjs 가 만듦)의 길이를 읽어 장면 시작 시각을 계산합니다.
// 메신저 장면은 실제 메신저 화면이 아니라 직접 그린 모션그래픽입니다(상표 · 로고 없음). 이름 · 메시지는 모두 지어낸 것입니다.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname);
const RAW = path.join(ROOT, "raw");
const FILM = path.join(RAW, "film");
const ASSETS = path.join(FILM, "assets");
fs.mkdirSync(ASSETS, { recursive: true });

const probe = (file) => Number(spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file], { encoding: "utf8" }).stdout.trim());
const copy = (from, name) => fs.copyFileSync(from, path.join(ASSETS, name));

// 장면 순서. video 는 촬영 클립, chat 은 메신저 모션그래픽
const TITLE = 4;
const CHAT = 5.4;
const OUTRO = 4.5;
const scenes = [
  { id: "create", video: true, step: "1", title: "스노우볼 만들기", lines: ["트리 색 · 소품 · 받침대 · 눈 색깔을 골라 꾸미고", "명판에 새길 닉네임과 ID · 비밀번호를 정해요", "완성되면 링크를 복사해 친구에게 보내요"] },
  { id: "chat1", chat: true, step: "2", title: "친구에게 링크 보내기", lines: ["복사한 링크를 메신저로 보내면", "친구가 눌러서 바로 들어와요"] },
  { id: "attach", video: true, step: "3", title: "오너먼트에 마음 담아 달기", lines: ["친구는 가입 없이 오너먼트 모양과 색을 고르고", "메시지를 적어 스노우볼에 달아요"], guard: "빈 칸으로 누르면 안내와 함께 막혀요" },
  { id: "read", video: true, step: "4", title: "받은 메시지 읽기", lines: ["주인만 스노우볼을 열어", "오너먼트에 담긴 메시지를 읽을 수 있어요"] },
  { id: "gift", video: true, step: "5", title: "기념 메시지 먼저 보내기", lines: ["상대에게 스노우볼이 없어도", "오너먼트 하나와 메시지를 링크로 보내요"] },
  { id: "chat2", chat: true, step: "6", title: "오너먼트 선물하기", lines: ["받는 사람은 링크를 눌러", "오너먼트와 메시지를 열어 봐요"] },
  { id: "receive", video: true, step: "7", title: "받은 오너먼트로 내 스노우볼 만들기", lines: ["메시지를 열어 읽고", "내 스노우볼을 만들면 받은 오너먼트가 달려 저장돼요"] },
  { id: "collection", video: true, step: "8", title: "내 스노우볼 컬렉션", lines: ["같은 ID 로 다시 들어오면 내 스노우볼 목록이 보여요", "테마마다 더 만들 수 있고, 골라서 바로 들어가요"], guard: "틀린 비밀번호는 막고, 다섯 번 틀리면 10분 잠겨요" },
  { id: "themes", video: true, step: "9", title: "생일 · 새해 스노우볼도", lines: ["첫 화면에서 테마를 바꾸면", "생일 케이크와 새해 스노우볼로 만들 수 있어요"] },
];

let t = TITLE;
for (const s of scenes) {
  if (s.video) {
    copy(path.join(RAW, `${s.id}.mp4`), `${s.id}.mp4`);
    s.duration = Math.floor(probe(path.join(RAW, `${s.id}.mp4`)) * 30) / 30;
  } else s.duration = CHAT;
  s.start = Math.round(t * 1000) / 1000;
  t = s.start + s.duration;
}
const outroStart = Math.round(t * 1000) / 1000;
const total = Math.round((outroStart + OUTRO) * 1000) / 1000;

// 음악: 서비스의 크리스마스 캐롤 두 곡을 이어서
const publicAudio = path.join(ROOT, "..", "..", "public", "audio");
copy(path.join(publicAudio, "carol-1.mp3"), "carol-1.mp3");
copy(path.join(publicAudio, "carol-2.mp3"), "carol-2.mp3");
const carol1 = Math.min(Math.floor(probe(path.join(publicAudio, "carol-1.mp3")) * 10) / 10, total);
copy(path.join(ROOT, "..", "..", "app", "opengraph-image.jpg"), "og.jpg");
copy(path.join(ROOT, "..", "ait-store", "logo-600.png"), "logo.png");

const f = (n) => String(Math.round(n * 1000) / 1000);
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

// 휴대폰 화면 자리 (1920×1080 안)
const PHONE = { x: 1150, y: 60, w: 444, h: 960 };

const captions = scenes
  .map(
    (s) => `      <section id="cap-${s.id}" class="clip cap" data-start="${f(s.start)}" data-duration="${f(s.duration)}" data-track-index="2">
        <div class="cap-step"><span>${s.step}</span> / ${scenes.length}</div>
        <h2 class="cap-title">${esc(s.title)}</h2>
${s.lines.map((l) => `        <p class="cap-line">${esc(l)}</p>`).join("\n")}
${s.guard ? `        <div class="cap-guard"><b>방어 장면</b>${esc(s.guard)}</div>` : ""}
      </section>`,
  )
  .join("\n");

const videos = scenes
  .filter((s) => s.video)
  .map((s) => `      <video id="v-${s.id}" class="clip shot" src="assets/${s.id}.mp4" muted playsinline data-start="${f(s.start)}" data-duration="${f(s.duration)}" data-track-index="1"></video>`)
  .join("\n");

const chat = (s, { me, friend, friendInitial, sent, cardTitle, cardDesc, cardUrl, reply, time }) => `      <section id="${s.id}" class="clip chat" data-start="${f(s.start)}" data-duration="${f(s.duration)}" data-track-index="1">
        <div class="chat-head"><span class="chat-back">‹</span><b>${esc(friend)}</b><span class="chat-menu">≡</span></div>
        <div class="chat-body">
          <div class="chat-date">2026년 12월 ${time.day}일</div>
          <div class="row mine" id="${s.id}-m1"><span class="when">${time.a}</span><div class="bubble">${esc(sent)}</div></div>
          <div class="row mine" id="${s.id}-m2">
            <span class="when">${time.a}</span>
            <div class="card" id="${s.id}-card">
              <img src="assets/og.jpg" alt="" />
              <div class="card-text"><b>${esc(cardTitle)}</b><span>${esc(cardDesc)}</span><i>${esc(cardUrl)}</i></div>
              <div class="tap" id="${s.id}-tap"></div>
            </div>
          </div>
          <div class="row theirs" id="${s.id}-m3"><div class="face">${esc(friendInitial)}</div><div class="col"><em>${esc(friend)}</em><div class="bubble">${esc(reply)}</div></div><span class="when">${time.b}</span></div>
        </div>
        <div class="chat-input"><span>＋</span><div>메시지 입력</div><span class="send">↑</span></div>
        <div class="chat-me">${esc(me)}의 휴대폰</div>
      </section>`;

const chats = [
  chat(scenes.find((s) => s.id === "chat1"), {
    me: "민지",
    friend: "하늘",
    friendInitial: "하",
    sent: "내 스노우볼 만들었어! 오너먼트 하나 달아 줘 🎄",
    cardTitle: "민지 님의 스노우볼",
    cardDesc: "스노우볼에 마음을 담은 오너먼트를 달아 주세요.",
    cardUrl: "snowglobe-rolling-paper.vercel.app",
    reply: "우와 예쁘다! 바로 달게 ✨",
    time: { day: 24, a: "오후 7:12", b: "오후 7:13" },
  }),
  chat(scenes.find((s) => s.id === "chat2"), {
    me: "하늘",
    friend: "준호",
    friendInitial: "준",
    sent: "준호야, 연말 선물이야 🎁 눌러서 열어 봐!",
    cardTitle: "하늘님이 기념 메시지를 보냈어요",
    cardDesc: "눌러서 오너먼트를 열어 보세요.",
    cardUrl: "snowglobe-rolling-paper.vercel.app",
    reply: "감동이야… 내 스노우볼에 달아 둘게!",
    time: { day: 24, a: "오후 7:20", b: "오후 7:21" },
  }),
].join("\n");

// 자막 · 메신저 등장 타이밍 (GSAP, 전체 시간 기준)
const capTweens = scenes
  .map((s) => {
    const q = `#cap-${s.id}`;
    return `      tl.fromTo("${q} .cap-step", { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: 0.45, ease: "power2.out" }, ${f(s.start + 0.1)});
      tl.fromTo("${q} .cap-title", { opacity: 0, y: 26 }, { opacity: 1, y: 0, duration: 0.55, ease: "power3.out" }, ${f(s.start + 0.2)});
      tl.fromTo("${q} .cap-line", { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: 0.5, ease: "power2.out", stagger: 0.14 }, ${f(s.start + 0.45)});
${s.guard ? `      tl.fromTo("${q} .cap-guard", { opacity: 0, scale: 0.92 }, { opacity: 1, scale: 1, duration: 0.5, ease: "back.out(1.6)" }, ${f(s.start + 1.1)});\n` : ""}      tl.to("${q} > *", { opacity: 0, duration: 0.3, ease: "power1.in" }, ${f(s.start + s.duration - 0.32)});`;
  })
  .join("\n");

const chatTweens = scenes
  .filter((s) => s.chat)
  .map((s) => {
    const q = `#${s.id}`;
    const at = (d) => f(s.start + d);
    return `      tl.fromTo("${q} .chat-head, ${q} .chat-body .chat-date, ${q} .chat-input, ${q} .chat-me", { opacity: 0 }, { opacity: 1, duration: 0.35 }, ${at(0.05)});
      tl.fromTo("${q}-m1", { opacity: 0, y: 30, scale: 0.9 }, { opacity: 1, y: 0, scale: 1, duration: 0.4, ease: "back.out(1.5)", transformOrigin: "100% 100%" }, ${at(0.6)});
      tl.fromTo("${q}-m2", { opacity: 0, y: 30, scale: 0.9 }, { opacity: 1, y: 0, scale: 1, duration: 0.45, ease: "back.out(1.4)", transformOrigin: "100% 100%" }, ${at(1.2)});
      tl.fromTo("${q}-m3", { opacity: 0, y: 30, scale: 0.9 }, { opacity: 1, y: 0, scale: 1, duration: 0.4, ease: "back.out(1.5)", transformOrigin: "0% 100%" }, ${at(2.4)});
      tl.fromTo("${q}-tap", { opacity: 0, scale: 0.4 }, { opacity: 1, scale: 1, duration: 0.25, ease: "power2.out" }, ${at(3.8)});
      tl.to("${q}-tap", { opacity: 0, scale: 2.2, duration: 0.5, ease: "power2.out" }, ${at(4.05)});
      tl.to("${q}-card", { scale: 0.96, duration: 0.12, ease: "power1.in" }, ${at(3.85)});
      tl.to("${q}-card", { scale: 1, duration: 0.25, ease: "back.out(2)" }, ${at(4.0)});
      tl.to("${q} > *", { opacity: 0, duration: 0.35, ease: "power1.in" }, ${at(CHAT - 0.4)});`;
  })
  .join("\n");

const html = `<!doctype html>
<html lang="ko">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=1920, height=1080" />
    <title>스노우볼 롤링페이퍼 시연 영상</title>
    <script src="https://cdn.jsdelivr.net/npm/gsap@3.14.2/dist/gsap.min.js"></script>
    <style>
      body { margin: 0; background: #060b1c; color: #f5f1ea; font-family: system-ui, sans-serif; word-break: keep-all; }
      #root { position: relative; width: 100%; height: 100%; overflow: hidden; }
      .bg { position: absolute; inset: 0; background: radial-gradient(1200px 800px at 72% 45%, #1b2a5a 0%, #0b1330 55%, #050916 100%); }
      .snow { position: absolute; border-radius: 50%; background: #fff; }

      /* 휴대폰 */
      .phone { position: absolute; left: ${PHONE.x - 16}px; top: ${PHONE.y - 16}px; width: ${PHONE.w + 32}px; height: ${PHONE.h + 32}px; border-radius: 62px; background: #0a0d18; box-shadow: 0 0 0 2px #2c3558, 0 40px 90px rgba(0, 0, 0, 0.55), 0 0 120px rgba(120, 150, 255, 0.12); }
      .phone-screen { position: absolute; left: ${PHONE.x}px; top: ${PHONE.y}px; width: ${PHONE.w}px; height: ${PHONE.h}px; border-radius: 46px; background: #0b1020; }
      .shot { position: absolute; left: ${PHONE.x}px; top: ${PHONE.y}px; width: ${PHONE.w}px; height: ${PHONE.h}px; border-radius: 46px; object-fit: cover; }

      /* 왼쪽 설명 */
      .cap { position: absolute; left: 150px; top: 0; width: 880px; height: 100%; display: flex; flex-direction: column; justify-content: center; gap: 22px; }
      .cap-step { font-size: 30px; font-weight: 600; color: #b8bcc9; letter-spacing: 0.04em; }
      .cap-step span { display: inline-grid; place-items: center; width: 60px; height: 60px; margin-right: 12px; border-radius: 50%; background: #c8363d; color: #fff; font-size: 32px; font-weight: 800; }
      .cap-title { margin: 6px 0 14px; font-size: 76px; line-height: 1.18; font-weight: 800; letter-spacing: -0.02em; }
      .cap-line { margin: 0; font-size: 36px; line-height: 1.45; color: #dfe2ec; }
      .cap-guard { align-self: flex-start; margin-top: 26px; padding: 18px 28px; border-radius: 22px; background: rgba(242, 196, 109, 0.14); border: 2px solid #f2c46d; font-size: 32px; line-height: 1.4; color: #fbe6b8; }
      .cap-guard b { display: block; font-size: 24px; letter-spacing: 0.08em; color: #f2c46d; }

      /* 제목 · 마무리 */
      .full { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 26px; background: radial-gradient(1100px 760px at 50% 45%, #1b2a5a 0%, #0b1330 55%, #050916 100%); text-align: center; }
      .full img { width: 230px; height: 230px; border-radius: 52px; box-shadow: 0 30px 80px rgba(0, 0, 0, 0.5); }
      .full h1 { margin: 0; font-size: 104px; font-weight: 800; letter-spacing: -0.02em; }
      .full p { margin: 0; font-size: 42px; color: #dfe2ec; }
      .full .small { font-size: 32px; color: #b8bcc9; }
      .full .url { margin-top: 8px; padding: 16px 34px; border-radius: 999px; background: #c8363d; font-size: 38px; font-weight: 700; color: #fff; }

      /* 메신저 모션그래픽 (직접 그린 화면) */
      .chat { position: absolute; left: ${PHONE.x}px; top: ${PHONE.y}px; width: ${PHONE.w}px; height: ${PHONE.h}px; border-radius: 46px; overflow: hidden; background: #b9cbdc; color: #1c1f26; display: flex; flex-direction: column; }
      .chat-head { display: flex; align-items: center; justify-content: space-between; padding: 54px 22px 16px; font-size: 24px; background: rgba(255, 255, 255, 0.35); }
      .chat-head b { font-size: 25px; }
      .chat-back, .chat-menu { font-size: 34px; line-height: 1; color: #2b3140; }
      .chat-body { flex: 1; display: flex; flex-direction: column; gap: 14px; padding: 18px 16px; }
      .chat-date { align-self: center; padding: 6px 16px; border-radius: 999px; background: rgba(0, 0, 0, 0.12); font-size: 16px; color: #fff; }
      .row { display: flex; align-items: flex-end; gap: 8px; }
      .row.mine { justify-content: flex-end; }
      .row.theirs { justify-content: flex-start; align-items: flex-start; }
      .when { font-size: 14px; color: #5b6578; padding-bottom: 4px; white-space: nowrap; }
      .row.theirs .when { align-self: flex-end; }
      .bubble { max-width: 290px; padding: 13px 16px; border-radius: 18px; font-size: 20px; line-height: 1.4; }
      .mine .bubble { background: #ffe14a; border-bottom-right-radius: 6px; }
      .theirs .bubble { background: #fff; border-top-left-radius: 6px; }
      .face { display: grid; place-items: center; width: 48px; height: 48px; border-radius: 18px; background: #7d8fd6; color: #fff; font-size: 22px; font-weight: 700; }
      .col { display: flex; flex-direction: column; gap: 6px; }
      .col em { font-style: normal; font-size: 16px; color: #3b4354; }
      .card { position: relative; width: 300px; border-radius: 18px; overflow: hidden; background: #fff; box-shadow: 0 6px 18px rgba(0, 0, 0, 0.12); }
      .card img { display: block; width: 300px; height: 158px; object-fit: cover; }
      .card-text { display: flex; flex-direction: column; gap: 4px; padding: 12px 14px 14px; }
      .card-text b { font-size: 19px; }
      .card-text span { font-size: 16px; line-height: 1.35; color: #4a5263; }
      .card-text i { font-style: normal; font-size: 14px; color: #8a92a3; }
      .tap { position: absolute; left: 118px; top: 96px; width: 64px; height: 64px; border-radius: 50%; background: rgba(255, 255, 255, 0.55); border: 3px solid #fff; box-shadow: 0 0 0 2px rgba(0, 0, 0, 0.25); }
      .chat-input { display: flex; align-items: center; gap: 12px; padding: 14px 16px 30px; background: #fff; font-size: 24px; color: #8a92a3; }
      .chat-input div { flex: 1; padding: 10px 16px; border-radius: 999px; background: #f0f2f6; font-size: 18px; }
      .chat-input .send { display: grid; place-items: center; width: 38px; height: 38px; border-radius: 50%; background: #ffe14a; color: #1c1f26; font-size: 22px; }
      .chat-me { position: absolute; top: 18px; left: 0; right: 0; text-align: center; font-size: 15px; color: #3b4354; }
    </style>
  </head>
  <body>
    <div id="root" data-composition-id="main" data-start="0" data-width="1920" data-height="1080" data-duration="${f(total)}">
      <div class="bg"></div>
      <div id="snow"></div>
      <div class="phone"></div>
      <div class="phone-screen"></div>

${videos}

${chats}

${captions}

      <section id="title" class="clip full" data-start="0" data-duration="${f(TITLE)}" data-track-index="3">
        <img id="title-logo" src="assets/logo.png" alt="" />
        <h1 id="title-h">스노우볼 롤링페이퍼</h1>
        <p id="title-p">친구 마음이 쌓이는 3D 스노우볼</p>
        <p id="title-s" class="small">시연 영상 · 크리스마스 테마</p>
      </section>

      <section id="outro" class="clip full" data-start="${f(outroStart)}" data-duration="${f(OUTRO)}" data-track-index="3">
        <img id="outro-logo" src="assets/logo.png" alt="" />
        <h1 id="outro-h">마음을 스노우볼에 모아 보세요</h1>
        <p id="outro-p">크리스마스 · 새해 · 생일 테마</p>
        <div id="outro-url" class="url">snowglobe-rolling-paper.vercel.app</div>
      </section>

      <audio id="bgm-1" src="assets/carol-1.mp3" data-start="0" data-duration="${f(carol1)}" data-track-index="4" data-volume="0.32"></audio>
${carol1 < total ? `      <audio id="bgm-2" src="assets/carol-2.mp3" data-start="${f(carol1)}" data-duration="${f(total - carol1)}" data-track-index="4" data-volume="0.32"></audio>` : ""}
    </div>
    <script>
      // 배경의 눈: 자리와 크기는 고정된 수열로 정합니다(매번 같은 영상이 나오게)
      const snow = document.getElementById("snow");
      let seed = 7;
      const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
      for (let i = 0; i < 46; i++) {
        const dot = document.createElement("div");
        const size = 3 + rand() * 6;
        dot.className = "snow";
        dot.style.cssText = "left:" + (rand() * 1920).toFixed(0) + "px;top:" + (-40 - rand() * 1080).toFixed(0) + "px;width:" + size.toFixed(1) + "px;height:" + size.toFixed(1) + "px;opacity:" + (0.15 + rand() * 0.4).toFixed(2);
        snow.appendChild(dot);
      }

      const tl = gsap.timeline({ paused: true });
      document.querySelectorAll(".snow").forEach((dot, i) => {
        tl.to(dot, { y: 1180 + (i % 5) * 60, x: (i % 2 ? 1 : -1) * (30 + (i % 7) * 12), duration: ${f(total)}, ease: "none" }, 0);
      });

      tl.fromTo("#title-logo", { opacity: 0, scale: 0.8 }, { opacity: 1, scale: 1, duration: 0.7, ease: "back.out(1.6)" }, 0.15);
      tl.fromTo("#title-h", { opacity: 0, y: 40 }, { opacity: 1, y: 0, duration: 0.7, ease: "power3.out" }, 0.45);
      tl.fromTo("#title-p", { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.6, ease: "power2.out" }, 0.8);
      tl.fromTo("#title-s", { opacity: 0 }, { opacity: 1, duration: 0.6 }, 1.2);
      tl.to("#title > *", { opacity: 0, duration: 0.4, ease: "power1.in" }, ${f(TITLE - 0.45)});

${capTweens}

${chatTweens}

      tl.fromTo("#outro-logo", { opacity: 0, scale: 0.8 }, { opacity: 1, scale: 1, duration: 0.7, ease: "back.out(1.6)" }, ${f(outroStart + 0.2)});
      tl.fromTo("#outro-h", { opacity: 0, y: 36 }, { opacity: 1, y: 0, duration: 0.7, ease: "power3.out" }, ${f(outroStart + 0.5)});
      tl.fromTo("#outro-p", { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.6, ease: "power2.out" }, ${f(outroStart + 0.9)});
      tl.fromTo("#outro-url", { opacity: 0, scale: 0.9 }, { opacity: 1, scale: 1, duration: 0.5, ease: "back.out(1.6)" }, ${f(outroStart + 1.3)});
      window.__timelines["main"] = tl;
    </script>
  </body>
</html>
`;
fs.writeFileSync(path.join(FILM, "index.html"), html);
console.log(`장면 ${scenes.length}개, 전체 ${total}초 (${Math.floor(total / 60)}분 ${Math.round(total % 60)}초)`);
for (const s of scenes) console.log(`  ${String(s.start).padStart(8)}  ${s.id}  ${s.duration}s`);
