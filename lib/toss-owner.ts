// 앱인토스 번들에서 "내 스노우볼"을 누구 것으로 볼지 정하는 곳 (차명근, 2026-11-30)
//
// 토스 앱 안에서는 자체 로그인(ID + 비밀번호)을 쓸 수 없어서(검수 반려), 비밀번호 대신 아래 "주인 키"로 스노우볼을 묶습니다.
//  1) 토스가 주는 사용자 식별키(getAnonymousKey) — 토스 계정마다 같아서 휴대폰을 바꿔도 이어집니다
//  2) 그것을 받지 못하면(토스 앱이 아닌 브라우저로 번들을 열었을 때 등) 이 기기에서 만든 무작위 값 — 이 기기에서만 이어집니다
// DB 는 이 값을 그대로 두지 않고 해시만 저장합니다 (supabase/migrations/20261130090000_toss_owner.sql).
//
// 예전에 ID + 비밀번호로 만든 사람: 이 기기에 남아 있는 주인 토큰으로 "내 것"임을 확인하고 주인 키에 묶습니다 (linkDeviceGlobes).

import { linkToss } from "./api";

const DEVICE_KEY = "snowglobe:device-key";
const LINKED_KEY = "snowglobe:toss-linked"; // 이미 묶은 토큰 (앞 12자)
const OWNER_PREFIX = "snowglobe:owner:";

function deviceKey(): string {
  try {
    const saved = window.localStorage.getItem(DEVICE_KEY);
    if (saved) return saved;
    const made = `d:${crypto.randomUUID()}${crypto.randomUUID()}`.replace(/-/g, "");
    window.localStorage.setItem(DEVICE_KEY, made);
    return made;
  } catch {
    return `d:${crypto.randomUUID()}${crypto.randomUUID()}`.replace(/-/g, "");
  }
}

// 주인 키: 토스 식별키가 있으면 그것, 없으면 이 기기의 값
export async function ownerKey(): Promise<string> {
  try {
    const { getTossUserKey } = await import("./ait-sdk");
    const toss = await getTossUserKey();
    if (toss) return `t:${toss}`;
  } catch {
    // 토스 앱 기능을 쓸 수 없으면 이 기기의 값으로
  }
  return deviceKey();
}

// 이 기기에 남아 있는 주인 토큰들을 주인 키에 묶습니다. 이미 묶은 토큰은 다시 보내지 않습니다.
export async function linkDeviceGlobes(key: string): Promise<void> {
  let tokens: string[] = [];
  let linked: string[] = [];
  try {
    linked = JSON.parse(window.localStorage.getItem(LINKED_KEY) ?? "[]");
    for (let i = 0; i < window.localStorage.length; i++) {
      const name = window.localStorage.key(i);
      if (name?.startsWith(OWNER_PREFIX)) {
        const token = window.localStorage.getItem(name);
        if (token && !linked.includes(token.slice(0, 12))) tokens.push(token);
      }
    }
  } catch {
    return;
  }
  tokens = [...new Set(tokens)];
  for (const token of tokens) {
    const result = await linkToss(token, key);
    // 묶었거나, 토큰이 이미 만료돼 묶을 수 없으면 다시 시도하지 않습니다. 연결 오류면 다음에 다시 합니다
    if (result.ok) linked.push(token.slice(0, 12));
  }
  try {
    window.localStorage.setItem(LINKED_KEY, JSON.stringify(linked.slice(-100)));
  } catch {
    // 저장하지 못하면 다음에 다시 묶어 봅니다(이미 묶인 것은 DB 가 그대로 둡니다)
  }
}
