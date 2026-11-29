// 친구에게 보낼 링크를 복사하거나 공유 창으로 보냅니다 (차명근)
// 웹은 받은 주소 그대로, 앱인토스 번들은 토스 앱에서 열리는 링크로 바꿔서 씁니다 (lib/ait-sdk.ts).

import { IS_AIT } from "./ait";
import { copyText } from "./copy";

// 링크를 복사합니다. 성공하면 true. 실패하면 부른 쪽에서 showLinkToCopy 로 넘어갑니다.
export async function copyShareLink(url: string): Promise<boolean> {
  if (!IS_AIT) return copyText(url);
  const { tossCopy, tossShareLink } = await import("./ait-sdk");
  const link = await tossShareLink(url);
  return (await tossCopy(link)) || copyText(link);
}

// 휴대폰 공유 창으로 보냅니다 (앱인토스 번들 전용). 열었으면 true.
export async function openShareSheet(url: string, text: string): Promise<boolean> {
  const { tossShareLink, tossShareSheet } = await import("./ait-sdk");
  return tossShareSheet(`${text}\n${await tossShareLink(url)}`);
}
