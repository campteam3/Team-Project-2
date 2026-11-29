import type { Metadata } from "next";
import { connection } from "next/server";
import { cache, Suspense } from "react";
import GlobeView from "@/components/GlobeView";
import ModelPreload from "@/components/ModelPreload";
import GlobeStatus from "@/components/stage/GlobeStatus";
import { getGlobe } from "@/lib/api";
import { AIT_PAGE, IS_AIT } from "@/lib/ait";
import { ogImageFor, SITE_NAME } from "@/lib/site";
import { itemWord, KIND_EDGE, toKind, type GlobeKind } from "@/lib/theme";

// 주소의 닉네임 (풀 수 없는 주소면 그대로, 20자까지)
function nicknameOf(id: string) {
  let nickname = id;
  try {
    nickname = decodeURIComponent(id);
  } catch {
    // 풀 수 없는 주소면 그대로 씁니다
  }
  return nickname.trim().slice(0, 20);
}

// 이 스노우볼의 주제(크리스마스 · 새해 · 생일). DB 에 있어서 서버에서 읽습니다. 못 읽으면(없는 닉네임 · 연결 오류) 크리스마스로 봅니다.
// 링크 미리보기 글자와 모델 미리 받기가 함께 쓰므로, 요청 하나에서는 DB 를 한 번만 읽게 묶어 둡니다 (cache). 샘플(demo)은 크리스마스입니다.
// wanted: 주소의 테마(?kind=). 같은 ID 로 테마마다 스노우볼이 따로 있습니다 (차명근)
// 링크 미리보기에는 명판 이름(title)을 씁니다. ID 와 같으면(예전 스노우볼) "○○ 님의 스노우볼"
const globeInfo = cache(async (nickname: string, wanted: string | null, slot: number | null = null): Promise<{ kind: GlobeKind; slot: number; title: string | null }> => {
  if (nickname.toLowerCase() === "demo") return { kind: "christmas", slot: 1, title: null };
  const result = await getGlobe(nickname, wanted ? toKind(wanted) : null, slot);
  if (!result.ok || !result.data) return { kind: "christmas", slot: 1, title: null };
  const { title } = result.data;
  return { kind: result.data.kind ?? toKind(result.data.theme?.kind), slot: result.data.slot ?? 1, title: title.trim().toLowerCase() === nickname.toLowerCase() ? null : title };
});
const kindOf = async (nickname: string, wanted: string | null, slot: number | null = null) => (await globeInfo(nickname, wanted, slot)).kind;
const wantedKind = async (searchParams: PageProps<"/globe/[id]">["searchParams"]) => {
  const value = (await searchParams).kind;
  return typeof value === "string" ? value : null;
};
// 같은 테마의 몇 번째 스노우볼인지 (?n=2)
const wantedSlot = async (searchParams: PageProps<"/globe/[id]">["searchParams"]) => {
  const value = Number((await searchParams).n);
  return value > 1 ? Math.floor(value) : null;
};

// 앱인토스 번들에는 서버가 없어서 이 페이지를 /globe/view 한 장만 미리 만들어 둡니다 (닉네임은 ?id= 로 받음, lib/ait.ts).
// 웹 빌드에서는 값이 없어서(undefined) 예전처럼 주소마다 서버가 그립니다.
export const generateStaticParams = IS_AIT ? async () => [{ id: AIT_PAGE }] : undefined;

// 링크 미리보기: "○○ 님의 스노우볼". 설명 글자의 낱말은 주제를 따릅니다: 크리스마스는 "오너먼트", 생일 · 새해는 "장식" (이민정)
export async function generateMetadata({ params, searchParams }: PageProps<"/globe/[id]">): Promise<Metadata> {
  if (IS_AIT) return { title: "스노우볼" }; // 번들에서는 닉네임을 화면에서 읽으므로 여기서는 모릅니다
  const { id } = await params;
  const nickname = nicknameOf(id);

  const isDemo = nickname.toLowerCase() === "demo";
  const info = isDemo ? null : await globeInfo(nickname, await wantedKind(searchParams), await wantedSlot(searchParams));
  const image = ogImageFor(info?.kind); // 미리보기 그림도 주제를 따릅니다 (생일 · 새해는 그 주제의 스노우볼, 이민정)
  const title = isDemo ? "샘플 스노우볼" : (info?.title ?? `${nickname} 님의 스노우볼`);
  const description = isDemo
    ? "친구들의 메시지가 오너먼트로 달리는 스노우볼을 미리 구경해 보세요."
    : `${title}에 마음을 담은 ${itemWord(info?.kind).obj} 달아 주세요.`;

  return {
    title,
    description,
    openGraph: {
      type: "website",
      siteName: SITE_NAME,
      locale: "ko_KR",
      title,
      description,
      url: `/globe/${encodeURIComponent(nickname.toLowerCase())}${info && (info.kind !== "christmas" || info.slot > 1) ? `?${[info.kind !== "christmas" ? `kind=${info.kind}` : "", info.slot > 1 ? `n=${info.slot}` : ""].filter(Boolean).join("&")}` : ""}`,
      images: [image],
    },
    twitter: { card: "summary_large_image", title, description, images: [image.url] },
  };
}

// 위의 미리보기 정보가 주소(닉네임)에 따라 달라진다는 것을 Next.js 에 알려 주는 표시입니다.
// 화면에는 아무것도 그리지 않습니다. 지우면 개발 서버에서 오류 표시("Next.js encountered URL data
// in generateMetadata()")가 뜹니다. (Next.js 문서: generateMetadata > With Cache Components)
async function Connection() {
  await connection();
  return null;
}

function DynamicMarker() {
  return (
    <Suspense>
      <Connection />
    </Suspense>
  );
}

// 이 스노우볼의 종류(크리스마스 · 새해)에 맞는 3D 모델만 미리 받습니다 (차명근).
// 종류는 DB 에 있어서 서버에서 한 번 읽습니다. 못 읽으면(없는 닉네임 · 연결 오류) 크리스마스 모델을 받습니다.
// 샘플(demo)은 크리스마스입니다.
async function GlobeModelPreload({ params, searchParams }: Pick<PageProps<"/globe/[id]">, "params" | "searchParams">) {
  const { id } = await params;
  const nickname = nicknameOf(id);
  if (nickname.toLowerCase() === "demo") return <ModelPreload />;
  const kind = await kindOf(nickname, await wantedKind(searchParams), await wantedSlot(searchParams));
  // 로딩 화면의 배경 그림도 이 주제에 맞춥니다. 화면 코드는 데이터를 받기 전이라 주제를 모르므로, 서버가 먼저 알려 줍니다
  // (app/globals.css 의 .stage-backdrop 이 이 값을 읽습니다. 이민정)
  const picture = BACKDROP_PICTURE[kind];
  const edge = KIND_EDGE[kind];
  return (
    <>
      <ModelPreload kind={kind} />
      {/* 화면 밖(상태 표시줄 · 주소창 뒤)의 색도 처음부터 이 주제의 그림 가장자리 색으로 (김미영, lib/theme.ts 의 KIND_EDGE) */}
      <style>{`:root{--stage-web:url("/backgrounds/${picture}-web.webp");--stage-mobile:url("/backgrounds/${picture}-mobile.webp");--color-night-sky-top:${edge.top};--color-night-sky:${edge.bottom}}`}</style>
    </>
  );
}

// 주제별 배경 그림 파일 이름 (components/stage/backdropShared.ts 와 같게. 그쪽은 3D 코드라 여기서 불러오지 않음)
const BACKDROP_PICTURE: Record<GlobeKind, string> = { christmas: "village", newyear: "sunrise", birthday: "birthday" };

// 스노우볼 보기: /globe/스노우볼주소
export default function GlobePage({ params, searchParams }: PageProps<"/globe/[id]">) {
  // 앱인토스 번들: 서버에서 DB 를 읽지 않고, 화면이 닉네임(?id=)을 읽어 그립니다
  if (IS_AIT) {
    return (
      <>
        <ModelPreload />
        <Suspense fallback={<GlobeStatus kind="loading" />}>
          <GlobeView />
        </Suspense>
      </>
    );
  }
  return (
    <>
      <Suspense>
        <GlobeModelPreload params={params} searchParams={searchParams} />
      </Suspense>
      <Suspense fallback={<GlobeStatus kind="loading" />}>
        <GlobeView />
      </Suspense>
      <DynamicMarker />
    </>
  );
}
