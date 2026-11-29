// 주인 토큰을 이 브라우저에 저장합니다. 비밀번호는 저장하지 않습니다.
// 저장소를 쓸 수 없는 브라우저(시크릿 모드 등)에서도 오류 없이 지나갑니다.
// 같은 ID 로 테마마다(같은 테마도 번호마다) 스노우볼이 따로 있어서, 토큰도 ID + 테마 + 번호로 따로 둡니다 (차명근).
// 크리스마스는 예전 이름 그대로라, 이미 저장된 토큰이 그대로 쓰입니다.

import type { GlobeKind } from "./theme";

const base = (nickname: string) => `snowglobe:owner:${nickname.trim().toLowerCase()}`;
const key = (nickname: string, kind?: GlobeKind | null, slot?: number | null) => {
  const k = kind ?? "christmas";
  const n = slot && slot > 1 ? slot : 1;
  if (n > 1) return `${base(nickname)}:${k}:${n}`;
  return k === "christmas" ? base(nickname) : `${base(nickname)}:${k}`;
};

// 테마별 토큰이 없으면 예전 이름의 토큰을 돌려줍니다(테마가 생기기 전에 만든 생일 · 새해 스노우볼).
// 그 토큰이 다른 테마의 것이면 DB 가 받아 주지 않으므로(get_messages 의 p_kind) 주인으로 잘못 열리지 않습니다.
export function loadOwnerToken(nickname: string, kind?: GlobeKind | null, slot?: number | null): string | null {
  try {
    return window.localStorage.getItem(key(nickname, kind, slot)) ?? (kind && kind !== "christmas" && !(slot && slot > 1) ? window.localStorage.getItem(base(nickname)) : null);
  } catch {
    return null;
  }
}

export function saveOwnerToken(nickname: string, token: string, kind?: GlobeKind | null, slot?: number | null) {
  try {
    window.localStorage.setItem(key(nickname, kind, slot), token);
  } catch {
    // 저장하지 못하면 이번 방문에서만 주인으로 남습니다
  }
}

export function clearOwnerToken(nickname: string, kind?: GlobeKind | null, slot?: number | null) {
  try {
    window.localStorage.removeItem(key(nickname, kind, slot));
  } catch {
    // 지울 것이 없으면 그대로 둡니다
  }
}

// 닉네임을 주소에 넣을 때 쓰는 경로 (앱인토스 번들에서는 주소 규칙이 달라 lib/ait.ts 에서 정합니다)
export { globePath } from "./ait";
