"use client";

// 앱인토스 번들에서만 쓰는 시작 작업 (차명근): 토스 사용자 식별키를 받아 저장합니다. 화면에는 아무것도 그리지 않습니다.

import { useEffect } from "react";

export default function AitBoot() {
  useEffect(() => {
    void import("@/lib/ait-sdk").then(({ saveTossUserKey }) => saveTossUserKey());
  }, []);
  return null;
}
