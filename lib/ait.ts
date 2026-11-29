// 앱인토스(토스 앱 안의 미니앱)용 번들인지 알려 주는 값과, 그때 달라지는 주소 규칙 (차명근)
//
// 앱인토스 번들은 서버 없이 파일만 담는 정적 번들입니다 (npm run build:ait, scripts/build-ait.mjs).
// 서버가 없으면 /globe/닉네임 처럼 주소가 사람마다 달라지는 페이지를 미리 만들어 둘 수 없어서,
// 번들 안에서는 /globe/view?id=닉네임 · /gift/view?id=번호 한 장을 두고 뒤의 id 로 구분합니다.
// 웹(Vercel) 빌드에서는 IS_AIT 가 false 라 아래 함수들이 예전과 같은 주소를 돌려줍니다.

import { SITE_URL } from "./site";
import type { GlobeKind } from "./theme";

// 같은 ID 로 테마마다(같은 테마도 번호마다) 스노우볼이 따로 있어서, 크리스마스가 아니면 kind, 2번부터는 n 을 주소 뒤에 붙입니다
// (/globe/아이디?kind=birthday&n=2). 크리스마스 1번은 지금까지의 주소 그대로입니다. 차명근
const kindQuery = (kind?: GlobeKind | null, joiner = "?", slot?: number | null) => {
  const parts = [kind && kind !== "christmas" ? `kind=${kind}` : "", slot && slot > 1 ? `n=${slot}` : ""].filter(Boolean);
  return parts.length ? joiner + parts.join("&") : "";
};

export const IS_AIT = process.env.NEXT_PUBLIC_AIT === "1";

// 번들 안에서 주소가 달라지는 페이지 한 장의 이름 (app/globe/[id], app/gift/[id] 의 generateStaticParams 와 같게)
export const AIT_PAGE = "view";

// 웹 주소 규칙 (링크로 보낼 때는 항상 이쪽을 씁니다)
const globeWebPath = (nickname: string, kind?: GlobeKind | null, slot?: number | null) =>
  `/globe/${encodeURIComponent(nickname.trim().toLowerCase())}${kindQuery(kind, "?", slot)}`;
const giftWebPath = (giftId: string) => `/gift/${encodeURIComponent(giftId)}`;

// 화면 이동에 쓰는 경로
export const globePath = (nickname: string, kind?: GlobeKind | null, slot?: number | null) =>
  IS_AIT ? `/globe/${AIT_PAGE}?id=${encodeURIComponent(nickname.trim().toLowerCase())}${kindQuery(kind, "&", slot)}` : globeWebPath(nickname, kind, slot);
export const giftPath = (giftId: string) => (IS_AIT ? `/gift/${AIT_PAGE}?id=${encodeURIComponent(giftId)}` : giftWebPath(giftId));

// 친구에게 보내는 링크. 토스 앱 안의 주소는 밖에서 열리지 않으므로, 번들에서는 웹 배포 주소로 보냅니다.
const shareOrigin = () => (IS_AIT ? SITE_URL : window.location.origin);
export const globeShareUrl = (nickname: string, kind?: GlobeKind | null, slot?: number | null) => `${shareOrigin()}${globeWebPath(nickname, kind, slot)}`;
export const giftShareUrl = (giftId: string) => `${shareOrigin()}${giftWebPath(giftId)}`;

// 토스 앱에서 이 미니앱의 화면을 여는 주소(intoss://앱이름/경로). 앱이름은 apps-in-toss.config.ts 의 appName 과 같아야 합니다.
export const AIT_APP_NAME = "skku";

// 웹 주소(…/globe/닉네임 · …/gift/번호)를 토스 앱 안의 같은 화면 주소로 바꿉니다. 모르는 모양이면 미니앱의 첫 화면입니다.
export function aitDeepLink(webUrl: string): string {
  let pathname = "";
  let kind = "";
  let slot = "";
  try {
    const url = new URL(webUrl);
    pathname = url.pathname;
    kind = url.searchParams.get("kind") ?? "";
    slot = url.searchParams.get("n") ?? "";
  } catch {
    // 주소가 아니면 첫 화면으로
  }
  const [, page, id] = pathname.match(/^\/(globe|gift)\/([^/]+)\/?$/) ?? [];
  const extra =
    page === "globe" ? (/^(birthday|newyear)$/.test(kind) ? `&kind=${kind}` : "") + (/^[2-9]$|^[1-9][0-9]$/.test(slot) ? `&n=${slot}` : "") : "";
  return `intoss://${AIT_APP_NAME}${page && id ? `/${page}/${AIT_PAGE}?id=${id}${extra}` : ""}`;
}
