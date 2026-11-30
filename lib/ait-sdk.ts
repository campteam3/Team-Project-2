// 토스 앱 기능(앱인토스 SDK)을 부르는 곳 (차명근). 앱인토스 번들(IS_AIT)에서만 부릅니다.
//
// - SDK 는 부를 때 불러옵니다(import()). 웹 빌드의 화면 코드에는 SDK 가 들어가지 않습니다.
// - 토스 앱이 아닌 곳(PC 브라우저로 번들을 열어 볼 때)에서는 SDK 가 답을 주지 않으므로,
//   잠깐 기다렸다가 실패로 보고 부른 쪽이 원래 방식(브라우저 복사 등)으로 넘어가게 합니다.

import { aitDeepLink } from "./ait";

const sdk = () => import("@apps-in-toss/web-framework");

const WAIT_MS = 3000;
function withTimeout<T>(work: Promise<T>): Promise<T> {
  return Promise.race([work, new Promise<T>((_, reject) => setTimeout(() => reject(new Error("timeout")), WAIT_MS))]);
}

// 토스 앱에서 열리는 공유 링크. 웹 주소를 받아 같은 화면의 토스 링크로 바꿉니다. 만들지 못하면 웹 주소를 그대로 돌려줍니다.
export async function tossShareLink(webUrl: string): Promise<string> {
  try {
    const { Share } = await sdk();
    return await withTimeout(Share.createLink({ path: aitDeepLink(webUrl) }));
  } catch {
    return webUrl;
  }
}

// 토스 앱의 복사 기능. 성공하면 true.
export async function tossCopy(text: string): Promise<boolean> {
  try {
    const { Clipboard } = await sdk();
    await withTimeout(Clipboard.setText(text));
    return true;
  } catch {
    return false;
  }
}

// 휴대폰의 공유 창을 엽니다. 열었으면 true.
export async function tossShareSheet(message: string): Promise<boolean> {
  try {
    const { Share } = await sdk();
    await withTimeout(Share.sendMessage({ message }));
    return true;
  } catch {
    return false;
  }
}

// 사용자 식별키(토스가 이 미니앱의 사용자마다 주는 값)를 받아 이 기기에 저장해 둡니다.
const USER_KEY = "snowglobe:toss-user";
export async function saveTossUserKey(): Promise<void> {
  try {
    const { User } = await sdk();
    const result = await withTimeout(User.getAnonymousKey());
    if (result?.type === "HASH") window.localStorage.setItem(USER_KEY, result.hash);
  } catch {
    // 오래된 토스 앱이거나 토스 앱이 아니면 받지 못합니다. 서비스는 그대로 쓸 수 있습니다.
  }
}

// 저장해 둔 토스 사용자 식별키. 없으면 한 번 더 받아 봅니다. 받지 못하면 null (토스 앱이 아니거나 오래된 토스 앱)
export async function getTossUserKey(): Promise<string | null> {
  try {
    const saved = window.localStorage.getItem(USER_KEY);
    if (saved) return saved;
  } catch {
    // 저장소를 못 쓰면 바로 받아 봅니다
  }
  await saveTossUserKey();
  try {
    return window.localStorage.getItem(USER_KEY);
  } catch {
    return null;
  }
}

// 토스의 뒤로 가기(네비게이션 바 · 안드로이드 뒤로 버튼)를 눌렀을 때 handler 를 대신 부릅니다.
// 돌려주는 함수를 부르면 원래 동작(이전 화면 · 미니앱 닫기)으로 돌아갑니다.
export function onTossBack(handler: () => void): () => void {
  let off: (() => void) | null = null;
  let cancelled = false;
  sdk()
    .then(({ graniteEvent }) => {
      if (cancelled) return;
      off = graniteEvent.addEventListener("backEvent", { onEvent: handler });
    })
    .catch(() => {});
  return () => {
    cancelled = true;
    off?.();
  };
}
