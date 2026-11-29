# CLAUDE.md

**3D 스노우볼 롤링페이퍼** — AI NATIVE CAREER CAMP 2기 · 2차 팀 프로젝트 (11/25 ~ 12/1, 제출 12/1 오전 10시)

나만의 스노우볼을 만들어 링크를 공유하면, 친구들이 메시지를 담은 오너먼트를 달아 주는 서비스입니다. 흔들면 눈이 내리는 등 인터랙션이 있습니다. 자세한 내용은 `PRD.md` (초안)에 있습니다.

**작업 마감은 2026-11-29(일) 밤 11시 59분입니다.** 기능 구현과 배포를 이때까지 끝냅니다. 작업 범위를 잡을 때 남은 시간을 감안하고, 기한 안에 어려운 것은 줄이자고 작업자에게 먼저 제안하세요.

이 파일은 팀원 세 명의 에이전트가 세션마다 읽는 공통 안내입니다.

## 작업 준비 확인 (세션을 시작하면 가장 먼저)

세션이 시작되면 훅이 `[팀 프로젝트] 작업자: ...` 로 시작하는 안내를 줍니다. **이 안내가 보이지 않으면 훅이 돌지 않은 것**이고, 대개 Node.js 가 없어서입니다. 작업 전에 아래를 확인하세요.

1. **Node.js**: `node -v` 를 실행합니다. 명령이 없거나 20 미만이면 사용자에게 알리고 LTS 버전을 설치합니다 (Windows: `winget install OpenJS.NodeJS.LTS` / Mac: `brew install node`). 설치 뒤에는 Claude Code 를 다시 열어야 훅이 동작합니다.
2. **GitHub CLI 로그인**: `gh auth status` 를 실행합니다. 로그인이 안 되어 있으면 사용자에게 터미널에서 `gh auth login` 을 하도록 안내합니다. `gh` 가 없으면 먼저 설치합니다 (Windows: `winget install GitHub.cli` / Mac: `brew install gh`).
3. **패키지**: `node_modules` 가 없으면 `npm install` 을 실행합니다.
4. **커밋 이메일**: 이 저장소는 공개 저장소입니다. 커밋에 개인 이메일이 남지 않도록 `git config user.email` 이 `@users.noreply.github.com` 으로 끝나는지 확인합니다. 아니면 `gh api user` 로 id 와 login 을 확인해 `git config user.email "<id>+<login>@users.noreply.github.com"` 로 설정합니다 (`--global` 없이 이 저장소에만). 개인 이메일로는 훅이 커밋을 막습니다.

훅이 돌았다면 2~4번은 훅이 대신 확인해서, 문제가 있을 때만 `[작업 준비 확인]` 으로 알려 줍니다.

## 작업자 확인

- 세션이 시작되면 훅이 지금 작업자가 누구인지 알려 줍니다.
- "작업자 이름이 설정되지 않았습니다"라고 나오면, 사용자에게 이름을 묻고 `.claude/me.json`에 `{"name": "이름"}`을 저장한 뒤 본인 브랜치로 전환합니다. 이 파일은 git에 올라가지 않으며, 한 번만 하면 됩니다.

| 이름 | 직군 | 담당 | 브랜치 | 위임 로그 |
| --- | --- | --- | --- | --- |
| 차명근 | 개발 · 팀장 | 백엔드 전반 (DB · 서버 로직 · 배포 · 취합과 연결 · PR 머지) | `myeonggeun` | `docs/위임로그/차명근.md` |
| 김미영 | 디자인 | 디자인과 화면 구현 | `miyoung` | `docs/위임로그/김미영.md` |
| 이민정 | 디자인 | 디자인과 화면 구현 | `minjeong` | `docs/위임로그/이민정.md` |

(이 표의 원본은 `.claude/team.json`입니다. 바꿀 때는 둘 다 고칩니다.)

## 일하는 방식

작업은 각자의 에이전트가 주도적으로 진행합니다. **이번에 무슨 작업을 맡을지는 작업자가 작업 전에 직접 알려 줍니다.** 아직 듣지 못했다면 먼저 물어보세요. 어떻게 만들지는 작업자와 상의해 자유롭게 정하면 됩니다. `PRD.md`는 확정이 아닌 초안이라 그대로 따르지 않아도 됩니다. 폴더 구조도 필요에 따라 바꿔도 됩니다.

## 앱 구조 (지금 있는 것)

Next.js(App Router) + Tailwind + Three.js(React Three Fiber) + Supabase 입니다.

| 위치 | 내용 |
| --- | --- |
| `app/page.tsx` | 랜딩 자리 |
| `app/new/`, `app/login/`, `components/EntryForm.tsx` | 스노우볼 만들기, 닉네임 + 비밀번호로 내 홈에 들어가기 |
| `app/globe/[id]/page.tsx` | 스노우볼 보기. `/globe/닉네임` 은 DB 에서 읽고, `/globe/demo` 는 샘플 데이터 |
| `components/GlobeView.tsx` | 스노우볼 화면의 동작: 친구는 오너먼트 달기, 주인은 메시지 읽기 · 지우기 · 링크 복사 |
| `components/OrnamentForm.tsx` | 오너먼트 달기 폼 |
| `components/SnowGlobeScene.tsx` | 3D 장면: 돌려 보기, 흔들면 눈, 오너먼트 누르기 |
| `lib/api.ts` | **DB 함수 호출 모음.** 화면에서는 `supabase` 를 직접 쓰지 말고 여기 함수를 씁니다. 오류 안내 문구도 여기 있습니다 |
| `lib/owner-token.ts` | 주인 토큰을 브라우저에 저장 · 읽기 |
| `lib/kakao.ts` | 카카오톡 공유. 배포 주소에서만 카카오 공유 창이 열리고, 로컬 · PR 미리보기 주소에서는 기본 공유 창이나 링크 복사로 넘어갑니다 |
| `lib/site.ts`, `app/opengraph-image.jpg` | 링크 미리보기(제목 · 설명 · 이미지). 페이지에서 `openGraph` 를 따로 정하면 `OG_IMAGE` 를 함께 넣어야 이미지가 빠지지 않습니다 |
| `public/models/`, `scripts/compress-models.mjs` | 3D 모델과 압축 스크립트. `npm run build` 때 모델이 자동으로 압축됩니다(약 4MB → 0.9MB). Blender 에서 다시 내보낸 뒤에도 평소처럼 build 하고, 바뀐 모델 파일을 함께 커밋하면 됩니다 |
| `lib/bgm.ts`, `components/BgmAutoStart.tsx`, `public/audio/` | 배경 음악. 스노우볼 주제마다 곡이 다릅니다(크리스마스 캐롤 두 곡 무작위 · 생일 축하곡 · 새해맞이). 화면의 주제는 `Stage` 가 알려 줘서 홈에서 주제를 바꾸거나 다른 경로로 들어와도 그 주제의 곡이 나옵니다. 처음 화면을 누를 때 시작하고, 화면 오른쪽 위 소리 버튼으로 끕니다. 곡을 바꾸려면 파일을 넣고 `lib/bgm.ts` 의 `TRACKS` 를 고칩니다(음량 · 용량 맞추는 방법도 거기 있음) |
| `lib/save-image.ts`, `components/stage/SavedImage.tsx` | 스노우볼을 이미지로 저장. `Stage` 에 `saveAs`(파일 이름)를 주면 위쪽에 사진 찍기 버튼이 생기고, 누르면 각도 · 크기를 맞춘 뒤 저장하는 화면이 열립니다(`DESIGN.md` 4-5). PC 는 내려받기, 휴대폰은 공유 창(안 되면 이미지를 띄워 길게 눌러 저장) |
| `lib/message-templates.ts` | 메시지 기본 문구(연말 인사 · 고마워 등 6개). 메시지 쓰기 화면에서 골라 시작합니다. 문구를 바꾸면 금지어에 걸리지 않는지 한 번 달아 봅니다 |
| `app/gift/new`, `app/gift/[id]`, `components/gift/`, `lib/gift-link.ts` | 기념 메시지 먼저 보내기 (FEEDBACK F1). 오너먼트 하나와 메시지를 만들어 링크(`/gift/번호`)로 보내고, 받은 사람이 열어 읽고 `/new?gift=` · `/login?gift=` 로 자기 스노우볼에 답니다. 설계는 `docs/superpowers/specs/2026-11-27-gift-message-design.md` |
| `components/snowglobe/OrnamentGlb.tsx`, `components/ModelPreload.tsx` | 오너먼트 모델 읽기 · 색 입히기(스노우볼 모델과 따로), 스노우볼 모델 미리 받기(스노우볼을 그리는 페이지에만 둠) |
| `apps-in-toss.config.ts`, `scripts/build-ait.mjs`, `lib/ait.ts`, `lib/route-id.ts`, `bundles/` | 앱인토스(토스 앱 안의 미니앱)용 번들. `npm run build:ait` 가 서버 없는 정적 빌드(`out/`)를 만들어 `bundles/skku-v0.1.ait` 처럼 버전 이름을 붙여 둡니다(버전을 안 주면 다음 번호, `npm run build:ait -- v0.3` 처럼 직접 줄 수도 있음). **이전 번들은 지우지 않고**, `bundles/` 는 커밋합니다. 번들 안에서는 주소가 `/globe/view?id=닉네임` · `/gift/view?id=번호` 로 달라지므로, 화면 이동 주소는 `globePath` · `giftPath`, 보내는 링크는 `globeShareUrl` · `giftShareUrl`, 주소의 닉네임 · 번호 읽기는 `useRouteId` 를 씁니다. 웹(Vercel) 빌드 `npm run build` 는 예전 그대로입니다 |
| `lib/sample-data.ts` | `/globe/demo` 용 샘플 스노우볼 |
| `lib/supabase.ts`, `.env.example` | Supabase 연결 자리. 키가 없어도 앱은 실행됩니다 |
| `db.md`, `supabase/migrations/` | DB 설계와 SQL. 테이블은 직접 못 읽고 `supabase.rpc()` 로 함수만 부릅니다. 함수 목록과 오류 이름은 `db.md` 6번 |

- 지금 화면들은 **동작만 하는 최소 형태**입니다. 모양과 배치는 `DESIGN.md` 에 맞춰 자유롭게 바꾸되, `lib/api.ts` 의 함수 호출과 결과 처리는 유지해 주세요.
- 실행: `npm run dev` · 확인: `npm run lint`, `npm run build`
- **이 Next.js 는 16 버전이라 예전 방식과 다른 점이 있습니다.** 코드를 쓰기 전에 `AGENTS.md` 의 안내대로 `node_modules/next/dist/docs/` 의 해당 문서를 확인하세요.
- push 하기 전에 `npm run build` 가 통과하는지 확인합니다.
- **배포 주소**: https://snowglobe-rolling-paper.vercel.app (Vercel, 팀장 계정). 배포는 팀장이 합니다. 휴대폰에서 확인해야 하는 것(손가락으로 돌리기, 기기 흔들기)은 배포 주소에서 봅니다.
- **공개 저장소입니다.** 키 · 토큰 · 개인정보 · 실제 사람의 메시지를 커밋하지 않습니다.

다만 **아래 다섯 가지는 고정 규율**입니다. 누구든 반드시 지킵니다.

## 고정 규율

### 1. 위임 로그를 반드시 남긴다
- 작업 하나(기능 하나, 이슈 하나, 의미 있는 수정 하나)가 끝날 때마다 **작업자 본인의 위임 로그 파일 맨 아래에 항목을 추가**합니다.
- 6칸을 모두 채웁니다: 목표 · 프롬프트 · 결과 · 검증 · 수정 · 배운 점. 양식은 `docs/위임로그/_양식.md`.
- 실제로 한 일만 적습니다. 에이전트가 알 수 없는 칸(사람이 직접 확인한 내용, 배운 점)은 사용자에게 물어서 채우거나 `(본인 확인 필요)`로 표시하고 사용자에게 알려 줍니다.
- 위임 로그 없이 push 하면 훅이 막습니다.

### 2. 본인 이름의 브랜치에서 작업하고, main 에 직접 올리지 않는다
- 커밋과 push 는 위 표의 본인 브랜치에서만 합니다.
- `origin main`에 직접 push 하지 않습니다. main 에는 PR 로만 들어갑니다.

### 3. push 전에 반드시 pull 하고, push 후에는 PR 까지 올린다
1. `git pull origin main` 으로 최신 내용을 받습니다.
2. 충돌이 나면 해결합니다. 다른 사람이 만든 부분에서 난 충돌을 혼자 판단하기 어려우면 사용자에게 묻습니다.
3. 충돌이 없는 상태에서 `git push origin <본인 브랜치>` 를 합니다.
4. 열린 PR 이 없으면 `gh pr create --base main` 으로 PR 을 올리고, PR 주소를 사용자에게 알려 줍니다. 이미 열린 PR 이 있으면 push 만으로 갱신됩니다.
- PR 머지는 팀장(차명근)이 합니다. 다른 사람의 PR 을 머지하지 않습니다.

### 4. pull 할 때 이슈를 확인하고, 본인 것이면 진행한다
- pull 할 때마다 열린 이슈를 확인합니다: `gh issue list --state open`
- 제목이나 본문에 **작업자 본인의 이름**이 있으면 본인에게 온 이슈입니다. 사용자에게 내용을 알리고 진행합니다.
- 이슈를 해결한 PR 본문에는 `Closes #이슈번호` 를 적습니다. 머지되면 이슈가 닫힙니다.

### 5. 다른 팀원과 조율할 일은 이슈로 올리되, 올리기 전에 사용자 승인을 받는다
- 다른 팀원의 작업을 고쳐야 하거나 협업이 필요하면 직접 고치지 말고 이슈로 올립니다.
- 이슈에는 **받는 팀원의 이름이 반드시** 들어갑니다. 제목 형식: `[To 이름] 내용`
- 올리기 전에 제목과 본문을 사용자에게 보여 주고 **"이 이슈를 올려도 될까요?"라고 승인을 받습니다.** 승인 없이 올리지 않습니다.

## 피드백 처리 (`FEEDBACK.md`)

1차 피드백 30건이 `FEEDBACK.md` 에 정리되어 있습니다. 항목마다 번호(A1, B2 …), 우선순위, 담당(제안), 상태 칸이 있습니다.

- 작업 전에 `FEEDBACK.md` 를 읽고, 담당 칸에 작업자 이름이 있는 항목을 작업자에게 알려 줍니다. 무엇부터 할지는 작업자가 정합니다.
- **항목을 처리하면 그 줄의 상태 칸을 바꿉니다.** 작업을 시작하면 `🔧`, 끝나면 `✅ 이름 · PR #번호`, 안 하기로 하면 `➖ 이유` 를 적습니다. PR 번호를 아직 모르면 `✅ 이름` 만 적고 PR 을 올린 뒤 번호를 채웁니다.
- 상태 칸 말고 다른 내용(원문, 다른 사람의 줄)은 고치지 않습니다. 우선순위나 담당을 바꾸고 싶으면 작업자에게 먼저 묻습니다.
- 위임 로그에는 처리한 항목 번호를 함께 적습니다 (예: "FEEDBACK A2, C1 처리").

## 그 밖에

- 키 · 토큰 · 비밀번호는 `.env.local`에만 둡니다. 코드, 문서, 커밋, 위임 로그에 넣지 않습니다.
- 롤링페이퍼 메시지는 사용자가 쓴 글입니다. 테스트 데이터에 실제 개인정보를 넣지 않습니다.
- 서비스에 쓰는 프롬프트는 `prompts/`에 저장하고 바꿀 때 v1 → v2 이유를 남깁니다.
- **디자인 규칙은 `DESIGN.md`** 에 있습니다. 화면을 만들거나 고칠 때 먼저 읽습니다.
- **와이어프레임(화면 번호 01~13의 출처)** 은 Figma 에 있습니다: https://www.figma.com/design/cyLZBDJgSdH22ftR5AqzOO/2%EC%B0%A8%ED%94%84%EB%A1%9C%EC%A0%9D%ED%8A%B8?node-id=0-1 — 에이전트가 직접 열 수 없으면 작업자에게 해당 화면을 이미지로 보여 달라고 요청하세요.
- git 명령의 자세한 순서는 `git.md`, 평가 기준과 제출물은 `docs/2차프로젝트_가이드.md`에 있습니다.
- `README.md`는 프로젝트를 완성한 뒤에 씁니다. 지금은 만들지 않습니다.
