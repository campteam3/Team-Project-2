import type { Metadata, Viewport } from "next";
import "./globals.css";
import AitBoot from "@/components/AitBoot";
import BgmAutoStart from "@/components/BgmAutoStart";
import { IS_AIT } from "@/lib/ait";
import { SITE_DESCRIPTION, SITE_NAME, SITE_TAGLINE, SITE_URL } from "@/lib/site";

// 링크를 붙여 넣었을 때 보이는 미리보기 정보. 이미지는 app/opengraph-image.jpg 를 자동으로 씁니다.
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: SITE_NAME, template: `%s · ${SITE_NAME}` },
  description: SITE_DESCRIPTION,
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    locale: "ko_KR",
    title: SITE_TAGLINE,
    description: SITE_DESCRIPTION,
    url: "/",
  },
  twitter: { card: "summary_large_image", title: SITE_TAGLINE, description: SITE_DESCRIPTION },
};

export const viewport: Viewport = {
  themeColor: "#020d28", // 배경 그림의 위쪽 가장자리 색 (globals.css 의 --color-night-sky-top 과 같은 값)
  viewportFit: "cover",
  // 앱인토스 번들: 두 손가락 확대 · 축소를 막습니다 (비게임 출시 기준). 웹은 그대로 확대할 수 있습니다.
  ...(IS_AIT ? { maximumScale: 1, userScalable: false } : {}),
};

// 글꼴: Pretendard (DESIGN.md 3장). 한글 글자를 필요한 만큼만 나눠 받는 CDN 판을 씁니다.
const PRETENDARD =
  "https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css";

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className="h-full antialiased">
      <head>
        <link rel="preconnect" href="https://cdn.jsdelivr.net" crossOrigin="anonymous" />
        <link rel="stylesheet" href={PRETENDARD} />
      </head>
      <body className="flex min-h-full flex-col">
        {children}
        {/* 아이폰 사파리는 화면 맨 위 · 맨 아래에 붙은 띠의 색을 상태 표시줄 · 주소창 뒤에 씁니다.
            배경 그림의 위(어두운 남색)와 아래(눈밭 보랏빛) 색이 달라서, 얇은 띠 두 개로 각각 알려 줍니다. 그림과 같은 색이라 눈에 띄지 않습니다 (이슈 #50) */}
        <div aria-hidden="true" className="pointer-events-none fixed inset-x-0 top-0 z-40 h-1 bg-night-sky-top sm:hidden" />
        <div aria-hidden="true" className="pointer-events-none fixed inset-x-0 bottom-0 z-40 h-1 bg-night-sky sm:hidden" />
        {/* 배경 음악: 처음 화면을 누르면 캐롤이 나옵니다. 끄는 버튼은 화면 오른쪽 위에 있습니다 */}
        <BgmAutoStart />
        {IS_AIT ? <AitBoot /> : null}
      </body>
    </html>
  );
}
