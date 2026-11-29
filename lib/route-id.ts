"use client";

// 주소에서 스노우볼 닉네임 · 기념 메시지 번호를 읽습니다 (차명근)
// 웹은 /globe/닉네임 의 닉네임 자리, 앱인토스 번들은 /globe/view?id=닉네임 의 id 를 읽습니다 (lib/ait.ts).
// useSearchParams 를 쓰므로 부르는 화면은 <Suspense> 안에 있어야 합니다.

import { useParams, useSearchParams } from "next/navigation";
import { IS_AIT } from "./ait";

export function useRouteId(): string {
  const params = useParams<{ id: string }>();
  const search = useSearchParams();
  return IS_AIT ? (search.get("id") ?? "") : params.id;
}
