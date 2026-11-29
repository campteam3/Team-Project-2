// 스노우볼이 가득 찼을 때(장식 39개) 이어 갈 곳을 찾습니다 (김미영)
// 같은 ID · 같은 테마의 스노우볼을 1번부터 차례로 읽어, 자리가 남은 첫 스노우볼의 번호를 알려 줍니다.
// DB 는 바꾸지 않고 누구나 부를 수 있는 getGlobe 만 씁니다 (메시지 내용은 오지 않음).

import { getGlobe } from "./api";
import { MAX_ORNAMENTS } from "./snowglobe";
import type { GlobeKind } from "./theme";

const MAX_GLOBES = 20; // 한 ID 로 만들 수 있는 스노우볼 수 (db.md 6번 create_globe)

// next: 자리가 남은 스노우볼의 번호 (없으면 null) · total: 그 테마의 스노우볼 수
export type Room = { next: number | null; total: number };

export async function findRoom(nickname: string, kind: GlobeKind, current = 1): Promise<Room> {
  let next: number | null = null;
  let total = current;
  for (let slot = 1; slot <= MAX_GLOBES; slot += 1) {
    if (slot === current) continue;
    const result = await getGlobe(nickname, kind, slot);
    if (!result.ok || !result.data) break; // 번호는 1부터 차례로 붙으므로, 없는 번호가 나오면 끝입니다
    total = Math.max(total, slot);
    if (next === null && result.data.ornaments.length < MAX_ORNAMENTS) next = slot;
  }
  return { next, total };
}

const ORDINALS = ["첫", "두", "세", "네", "다섯", "여섯", "일곱", "여덟", "아홉", "열"];

// 2 → "두 번째"
export const ordinal = (n: number) => (ORDINALS[n - 1] ? `${ORDINALS[n - 1]} 번째` : `${n}번째`);
