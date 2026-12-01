"use client";

// 앱인토스 번들에서만 쓰는 시작 작업 (차명근). 화면에는 아무것도 그리지 않습니다.
//  - 토스 사용자 식별키를 받아 저장합니다.
//  - 예전에 ID + 비밀번호로 만든 스노우볼이 이 기기에 있으면(주인 토큰), 토스 계정에 묶어 둡니다.
//    그러면 비밀번호 없이 "내 스노우볼"에서 열리고, 휴대폰을 바꿔도 이어집니다 (lib/toss-owner.ts, 2026-11-30)

import { useEffect } from "react";

export default function AitBoot() {
  useEffect(() => {
    void (async () => {
      try {
        const { saveTossUserKey } = await import("@/lib/ait-sdk");
        await saveTossUserKey();
        const { linkDeviceGlobes, ownerKey } = await import("@/lib/toss-owner");
        await linkDeviceGlobes(await ownerKey());
      } catch {
        // 묶지 못해도 "내 스노우볼"을 열 때 다시 시도합니다
      }
    })();
  }, []);
  return null;
}
