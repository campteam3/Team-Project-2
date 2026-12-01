// DB 함수 호출 모음. 함수 목록과 오류 이름은 db.md 6번을 보세요.
// 모든 함수는 { ok: true, data } 또는 { ok: false, code, message } 를 돌려줍니다.
// message 는 화면에 그대로 보여 줄 수 있는 안내 문구입니다.

import { IS_AIT } from "./ait";
import { getSupabase } from "./supabase";
import type { GlobeKind } from "./theme";

export type Ornament = {
  id: string;
  sender_name: string;
  shape: string;
  color: string;
  position: unknown;
  created_at: string;
  message?: string; // 주인이 읽을 때만 들어 있습니다
};

export type Globe = {
  nickname: string; // ID (주소 · 로그인). 같은 ID 로 테마마다 하나씩 있습니다
  kind?: GlobeKind; // 테마 (크리스마스 · 생일 · 새해)
  slot?: number; // 같은 ID · 같은 테마 안의 번호 (1, 2, …). 친구용 · 직장 동료용처럼 여러 개를 만들 수 있습니다
  title: string; // 명판에 보이는 이름 (겹쳐도 됨)
  theme: Record<string, unknown>;
  created_at: string;
  ornaments: Ornament[];
};

// 먼저 보내는 기념 메시지 (FEEDBACK F1). 링크(/gift/<id>)를 가진 누구나 읽습니다.
export type Gift = {
  id: string;
  sender_name: string;
  message: string;
  shape: string;
  color: string;
  created_at: string;
};

export type OpenResult =
  | { ok: true; owner_token: string }
  | { ok: false; reason: "invalid_password"; attempts_left: number }
  | { ok: false; reason: "locked"; retry_after_seconds: number }
  | { ok: false; reason: "globe_not_found" };

export type Result<T> = { ok: true; data: T } | { ok: false; code: string; message: string };

export const MESSAGE_MAX = 200; // DESIGN.md 기준. DB 도 200자까지 받습니다 (supabase/migrations 의 message_limit_200)
export const SENDER_MAX = 20;
export const NICKNAME_RULE = "한글, 영문, 숫자, _ , - 로 2~20자";

const MESSAGES: Record<string, string> = {
  invalid_nickname: `ID는 ${NICKNAME_RULE}로 정해 주세요.`,
  nickname_taken: "이미 쓰는 ID예요. 내 ID라면 처음 만들 때의 비밀번호를 적어 주세요.",
  too_many_globes: "한 ID로는 스노우볼을 20개까지 만들 수 있어요.",
  locked: "비밀번호를 여러 번 틀려서 잠겼어요. 10분 뒤에 다시 시도해 주세요.",
  invalid_title: "스노우볼 이름은 30자 안으로 정해 주세요.",
  invalid_password_format: "비밀번호는 4자 이상으로 정해 주세요.",
  invalid_theme: "꾸미기 값을 저장하지 못했어요.",
  globe_not_found: "스노우볼을 찾지 못했어요. ID를 다시 확인해 주세요.",
  invalid_sender_name: `이름을 1~${SENDER_MAX}자로 적어 주세요.`,
  invalid_message: `메시지를 1~${MESSAGE_MAX}자로 적어 주세요.`,
  invalid_shape: "장식 모양을 다시 골라 주세요.",
  invalid_color: "장식 색을 다시 골라 주세요.",
  invalid_position: "장식 위치를 저장하지 못했어요.",
  globe_full: "이 스노우볼은 장식이 가득 찼어요.",
  gift_not_found: "기념 메시지를 찾지 못했어요. 링크를 다시 확인해 주세요.",
  // 욕설이 들어 있으면 DB 가 막습니다 (목록은 supabase/migrations 의 banned_words). 닉네임 · 이름 · 메시지 모두 같은 안내를 씁니다
  banned_word: "금지어가 포함되어 있어 등록할 수 없어요. 다른 말로 적어 주세요.",
  too_many_requests: "잠시 뒤에 다시 달아 주세요. 한꺼번에 많이 달 수 없어요.",
  // 앱인토스 번들에는 비밀번호가 없어 "내 스노우볼"에서 다시 열도록 안내합니다
  invalid_owner_token: IS_AIT ? "다시 들어와 주세요. 내 스노우볼에서 다시 열면 돼요." : "다시 들어와 주세요. 닉네임과 비밀번호를 입력하면 돼요.",
  invalid_toss_key: "토스 계정 정보를 받지 못했어요. 잠시 뒤에 다시 시도해 주세요.",
  not_configured: "DB 연결 설정이 없어요. .env.local 을 확인해 주세요.",
  network: "연결이 불안정해요. 잠시 뒤에 다시 시도해 주세요.",
};

const fail = (code: string): { ok: false; code: string; message: string } => ({
  ok: false,
  code,
  message: MESSAGES[code] ?? MESSAGES.network,
});

async function call<T>(fn: string, args: Record<string, unknown>): Promise<Result<T>> {
  const supabase = getSupabase();
  if (!supabase) return fail("not_configured");
  try {
    const { data, error } = await supabase.rpc(fn, args);
    if (error) return fail(error.message in MESSAGES ? error.message : "network");
    return { ok: true, data: data as T };
  } catch {
    return fail("network");
  }
}

export const isNicknameAvailable = (nickname: string) =>
  call<boolean>("is_nickname_available", { p_nickname: nickname });

// theme: 꾸미기 값 (예: { tree: "green", prop: "star", base: "red", snow: "white" }). 값 목록은 lib/theme.ts
// 같은 ID 로 스노우볼을 더할 때(다른 테마든 같은 테마든)는 처음 만든 비밀번호가 맞아야 합니다. 실패하면 nickname_taken(비밀번호가 다름) · too_many_globes · locked
export async function createGlobe(
  nickname: string,
  password: string,
  title?: string,
  theme?: Record<string, unknown>,
): Promise<Result<{ nickname: string; kind: GlobeKind; slot: number; owner_token: string }>> {
  const result = await call<{ ok: boolean; reason?: string; nickname: string; kind: GlobeKind; slot: number; owner_token: string }>("create_globe", {
    p_nickname: nickname,
    p_password: password,
    p_title: title?.trim() || null,
    p_theme: theme ?? null,
  });
  if (result.ok && result.data.ok === false) return fail(result.data.reason ?? "network");
  return result;
}

export const openGlobe = (nickname: string, password: string) =>
  call<OpenResult>("open_globe", { p_nickname: nickname, p_password: password });

// kind 를 안 주면 크리스마스를 먼저, 없으면 그 ID 의 첫 스노우볼 (예전 링크용)
export const getGlobe = (nickname: string, kind?: GlobeKind | null, slot?: number | null) =>
  call<Globe | null>("get_globe", { p_nickname: nickname, p_kind: kind ?? null, p_slot: slot ?? null });

// 앱인토스 번들: 비밀번호 대신 주인 키(토스 식별키 또는 이 기기의 값, lib/toss-owner.ts)로 만들기 · 묶기 · 목록 (자체 로그인 금지, 2026-11-30)
// 이미 있는 ID 로 더 만들 때는 그 ID 가 같은 주인 키에 묶여 있어야 합니다. 아니면 nickname_taken
export async function createGlobeToss(
  nickname: string,
  key: string,
  title?: string,
  theme?: Record<string, unknown>,
): Promise<Result<{ nickname: string; kind: GlobeKind; slot: number; owner_token: string }>> {
  const result = await call<{ ok: boolean; reason?: string; nickname: string; kind: GlobeKind; slot: number; owner_token: string }>("create_globe_toss", {
    p_nickname: nickname,
    p_toss_key: key,
    p_title: title?.trim() || null,
    p_theme: theme ?? null,
  });
  if (result.ok && result.data.ok === false) return fail(result.data.reason ?? "network");
  return result;
}
// 이 기기의 주인 토큰으로 그 ID 의 스노우볼을 주인 키에 묶습니다 (예전에 ID + 비밀번호로 만든 사람 옮기기)
export async function linkToss(ownerToken: string, key: string): Promise<Result<{ nickname: string; linked: number }>> {
  const result = await call<{ ok: boolean; reason?: string; nickname: string; linked: number }>("link_toss", { p_owner_token: ownerToken, p_toss_key: key });
  if (result.ok && result.data.ok === false) return fail(result.data.reason ?? "network");
  return result;
}
// 주인 키에 묶인 스노우볼 목록 (여러 ID 일 수 있어 항목마다 nickname 이 있습니다)
export const openToss = (key: string) => call<{ ok: true; globes: AccountGlobe[] }>("open_toss", { p_toss_key: key });

// ID + 비밀번호로 그 ID 의 스노우볼 목록과 각 주인 토큰을 받습니다 (내 스노우볼 목록)
// nickname: 앱인토스의 목록(openToss)에서만 옵니다. 웹 목록은 모두 같은 ID 입니다
export type AccountGlobe = { kind: GlobeKind; slot: number; title: string; theme: Record<string, unknown>; ornament_count: number; owner_token: string; nickname?: string };
export type AccountResult = { ok: true; nickname: string; globes: AccountGlobe[] } | Exclude<OpenResult, { ok: true }>;
export const openAccount = (nickname: string, password: string) =>
  call<AccountResult>("open_account", { p_nickname: nickname, p_password: password });

// shape: 오너먼트 모양 ("ball" · "star" · "heart" · "cane" · "gift"). 값 목록은 lib/snowglobe.ts 의 ORNAMENT_SHAPES
export const addOrnament = (
  nickname: string,
  senderName: string,
  message: string,
  color: string,
  shape?: string,
  kind?: GlobeKind | null,
  slot?: number | null,
) =>
  call<Ornament>("add_ornament", {
    p_nickname: nickname,
    p_sender_name: senderName,
    p_message: message,
    p_color: color,
    p_shape: shape ?? "ball",
    p_kind: kind ?? null,
    p_slot: slot ?? null,
  });

// kind 를 주면 그 테마의 토큰일 때만 읽습니다 (같은 ID 의 다른 테마 토큰은 invalid_owner_token)
export const getMessages = (nickname: string, ownerToken: string, kind?: GlobeKind | null, slot?: number | null) =>
  call<Ornament[]>("get_messages", { p_nickname: nickname, p_owner_token: ownerToken, p_kind: kind ?? null, p_slot: slot ?? null });

export const deleteOrnament = (nickname: string, ownerToken: string, ornamentId: string) =>
  call<boolean>("delete_ornament", {
    p_nickname: nickname,
    p_owner_token: ownerToken,
    p_ornament_id: ornamentId,
  });

export const closeGlobe = (ownerToken: string) => call<boolean>("close_globe", { p_owner_token: ownerToken });

// ── 기념 메시지 먼저 보내기 (FEEDBACK F1) ──

export const createGift = (senderName: string, message: string, color: string, shape?: string) =>
  call<{ id: string }>("create_gift", {
    p_sender_name: senderName,
    p_message: message,
    p_color: color,
    p_shape: shape ?? "ball",
  });

// 없거나 형식이 틀린 번호는 data 가 null 입니다 (오류 아님)
export const getGift = (id: string) => call<Gift | null>("get_gift", { p_id: id });

// 기념 메시지를 내 스노우볼에 답니다. 이미 달았으면 already 가 true 입니다.
export const addGiftToGlobe = (id: string, nickname: string, ownerToken: string) =>
  call<{ ornament_id: string; already: boolean }>("add_gift_to_globe", {
    p_id: id,
    p_nickname: nickname,
    p_owner_token: ownerToken,
  });

// 비밀번호로 열기 결과를 화면 문구로 바꿉니다.
export function openFailureMessage(result: Exclude<OpenResult, { ok: true }>): string {
  if (result.reason === "invalid_password") {
    return `비밀번호가 맞지 않아요. ${result.attempts_left}번 더 틀리면 10분 동안 잠겨요.`;
  }
  if (result.reason === "locked") {
    const minutes = Math.max(1, Math.ceil(result.retry_after_seconds / 60));
    return `여러 번 틀려서 잠겼어요. 약 ${minutes}분 뒤에 다시 시도해 주세요.`;
  }
  return MESSAGES.globe_not_found;
}
