// 스노우볼 꾸미기 선택지와 기본값.
// DB 의 globes.theme(jsonb)에 { tree, prop, base, snow } 모양으로 저장합니다. (이슈 #10)
// 트리 · 받침대의 색 값은 3D 스노우볼에 그대로 입히는 색이고, 고르기 버튼의 동그라미에도 같은 색을 칠합니다. (FEEDBACK E2, 이민정)
// 기본값(초록 트리, 레드 받침대)만 모델 원래 색을 쓰므로, 그 둘의 값은 버튼에 칠하는 색입니다.
// 이미 저장된 스노우볼이 있으니 남아 있는 선택지의 id 는 바꾸지 않습니다. 없어진 선택지("deep" 짙은 초록)를 골랐던 스노우볼은 기본값으로 보입니다.
// 휴대폰 꾸미기 도크는 선택지를 한 줄에 놓고, 3개를 넘으면 옆으로 밀어서 넘깁니다.

export type ThemePart = "tree" | "prop" | "base" | "snow";

// trunk: 트리 색에만 씁니다. 그 트리 색에 어울리는 나무 기둥 색 (없으면 모델 원래 기둥 색)
// icon: 소품 고르기 버튼에 보일 그림 (없으면 꾸미기 도크가 id 로 찾습니다)
export type ThemeOption = { id: string; label: string; color: string; trunk?: string; icon?: string };

// 스노우볼 주제. DB 의 theme 에 kind 로 저장하고, 없거나 모르는 값이면 크리스마스입니다. (새해 스노우볼, 차명근 · 이슈 #83)
export const GLOBE_KINDS = ["christmas", "birthday", "newyear"] as const;
export type GlobeKind = (typeof GLOBE_KINDS)[number];
export const KIND_LABEL: Record<GlobeKind, string> = { christmas: "크리스마스", birthday: "생일", newyear: "새해" };
// 지금 고를 수 있는 주제
export const AVAILABLE_KINDS: GlobeKind[] = ["christmas", "birthday", "newyear"];
export const toKind = (value: unknown): GlobeKind => ((GLOBE_KINDS as readonly unknown[]).includes(value) ? (value as GlobeKind) : "christmas");

export type GlobeTheme = Record<ThemePart, string> & { kind: GlobeKind };

// 주제별 배경 그림(휴대폰용)의 위 · 아래 가장자리 색 (김미영).
// 아이폰 사파리 · 카카오톡은 상태 표시줄과 주소창 뒤에 페이지 바탕색을 보여 주는데, 이 색이 그림과 다르면 위아래에 띠처럼 보입니다.
// Stage 가 화면의 주제에 맞춰 이 값을 --color-night-sky-top · --color-night-sky 와 theme-color 에 넣습니다 (이슈 #50 의 값을 주제마다 따로).
// 그림을 바꾸면 그 그림의 맨 위 · 맨 아래 줄의 평균 색으로 다시 맞춥니다. 크리스마스 값은 globals.css 의 기본값과 같습니다.
// 아이폰(iOS 26)은 이 띠에 페이지를 그려 주지 않고 한 가지 색만 칠하므로, Stage 가 그림의 위 · 아래 끝을 이 색으로 서서히 물들여 경계가 보이지 않게 합니다.
export const KIND_EDGE: Record<GlobeKind, { top: string; bottom: string }> = {
  christmas: { top: "#020d28", bottom: "#393e70" },
  newyear: { top: "#121743", bottom: "#31232f" },
  birthday: { top: "#8ab9e6", bottom: "#e5d5cd" },
};

// 친구가 스노우볼에 다는 것을 부르는 말 (이민정). 크리스마스는 "오너먼트", 생일 · 새해는 "장식"입니다
// (생일은 케이크 토핑, 새해는 복주머니 · 방패연 · 노리개라 오너먼트가 아님). 주제를 모르면 "오너먼트"입니다.
// 받침이 달라 조사도 달라지므로(오너먼트를 · 장식을), 조사를 붙인 꼴을 함께 줍니다: noun 그대로, obj ~을/를, subj ~이/가, by ~(으)로
export function itemWord(kind?: GlobeKind) {
  const plain = kind === "birthday" || kind === "newyear";
  const noun = plain ? "장식" : "오너먼트";
  return { noun, obj: `${noun}${plain ? "을" : "를"}`, subj: `${noun}${plain ? "이" : "가"}`, by: `${noun}${plain ? "으로" : "로"}` };
}

type ThemePartInfo = { key: ThemePart; label: string; options: ThemeOption[] };

export const THEME_PARTS: ThemePartInfo[] = [
  {
    key: "tree",
    label: "트리",
    options: [
      // 나무 기둥은 원래 초록 트리에 맞춘 붉은 갈색이라, 다른 색 트리에는 그 색에 어울리는 기둥 색을 함께 입힙니다.
      { id: "green", label: "초록", color: "#38B562" },
      { id: "frost", label: "흰색", color: "#EEF3F3", trunk: "#B9A594" }, // 자작나무 같은 밝은 회갈색
      { id: "mint", label: "민트", color: "#86D8C4", trunk: "#A98B76" }, // 부드러운 코코아색
      { id: "pink", label: "분홍", color: "#F4A9C2", trunk: "#94707C" }, // 분홍 기운이 도는 회갈색
      { id: "black", label: "검정", color: "#2B2E35", trunk: "#382E2C" }, // 아주 짙은 고동색 (안쪽의 따뜻한 조명을 받아 화면에서는 더 밝게 보입니다)
    ],
  },
  {
    key: "prop",
    label: "소품",
    // 별은 트리 꼭대기에 항상 있고, 트리 아래 소품만 고릅니다 (#14 에서 이민정 님과 정함)
    // 소품은 하나만 고르는 것이 아니라 켜고 끄는 것입니다: 네 가지를 저마다 켜고 끕니다 (김미영 · 이민정).
    // 저장하는 값은 예전과 같은 글자 하나입니다: "both"(눈사람 + 선물 상자, 기본) · "gift" · "snowman" · "none"(없음). 아래 hasProp · toggleProp 참고
    // 루돌프("reindeer") · 과자집("house")도 hasProp · toggleProp 가 받습니다. 여기 options 에 넣으면 고르기 버튼이 생깁니다 (이슈 #75).
    options: [
      // 버튼 순서: 선물 상자(혼자), 그다음은 하나만 놓이는 짝끼리 붙여서 눈사람 · 과자집, 루돌프 · 우체통, 산타 · 썰매 (이민정, 2026-11-29.
      // 캐릭터(눈사람 · 루돌프 · 산타)끼리는 함께 놓을 수 있게 짝을 지음. 처음 순서는 김미영 님이 정한 선물 상자 · 과자집, 눈사람 · 루돌프 였음, 이슈 #75)
      { id: "gift", label: "선물 상자", color: "#C8363D" },
      { id: "snowman", label: "눈사람", color: "#F5F1EA" },
      { id: "house", label: "과자집", color: "#BD7D4D" },
      { id: "reindeer", label: "루돌프", color: "#DFA682" },
      // 루돌프 대신 산타 우체통 (트리 왼쪽 옆. 모델: scripts/blender/christmas_props2.py)
      { id: "mailbox", label: "우체통", color: "#DE3A40", icon: "/icons/prop-mailbox.svg" },
      // 트리 오른쪽 옆에 서는 산타 (모델: scripts/blender/santa.py), 산타 대신 같은 자리의 선물 실은 썰매 (모델: scripts/blender/christmas_props2.py)
      { id: "santa", label: "산타", color: "#DE3A40", icon: "/icons/prop-santa.svg" },
      { id: "sleigh", label: "썰매", color: "#C9353B", icon: "/icons/prop-sleigh.svg" },
    ],
  },
  {
    key: "base",
    label: "받침대",
    options: [
      { id: "red", label: "레드", color: "#ED4034" },
      { id: "wood", label: "나무", color: "#4B2F21" },
      { id: "night", label: "남색", color: "#18274F" },
      { id: "white", label: "흰색", color: "#F2EFE9" },
      { id: "pink", label: "분홍", color: "#F6C6D3" },
      { id: "green", label: "초록", color: "#1B4D3C" },
      { id: "black", label: "검정", color: "#28292E" },
    ],
  },
  {
    key: "snow",
    label: "눈 색깔", // "눈"만 적으면 처음 보는 사람이 무엇을 고르는지 알기 어려워서 바꿨습니다
    options: [
      { id: "white", label: "하얀 눈", color: "#FFFFFF" },
      { id: "gold", label: "금빛 눈", color: "#F6D79A" },
      { id: "blue", label: "푸른 눈", color: "#A9C8F0" },
    ],
  },
];

export const DEFAULT_THEME: GlobeTheme = { tree: "green", prop: "both", base: "red", snow: "white", kind: "christmas" };

// 생일 스노우볼의 소품: 꽃 풍선 · 하트 풍선 · 선물 상자를 모두 켠 값 (이민정)
const BIRTHDAY_PROPS = "gift+flowers+hearts";

// 그 주제로 처음 만들 때의 테마
// 새해 스노우볼은 소품 네 가지(담장 · 떡국 · 윷 · 복조리)를 모두 켠 채로 시작합니다
// 생일 스노우볼은 화이트 케이크 · 연보라 받침대, 소품 세 가지(꽃 풍선 · 하트 풍선 · 선물)를 모두 켠 채로 시작합니다 (김미영 · 이민정)
export const defaultTheme = (kind: GlobeKind): GlobeTheme =>
  kind === "birthday"
    ? { ...DEFAULT_THEME, kind, tree: "white", base: "lavender", prop: BIRTHDAY_PROPS }
    : { ...DEFAULT_THEME, kind, prop: kind === "newyear" ? "both+yut+bokjori" : DEFAULT_THEME.prop };

// 새해 스노우볼의 꾸미기: 트리 · 눈이 없어서 소품과 받침대만 고릅니다.
// 소품 값은 크리스마스와 같은 것을 씁니다: 담장(+까치) = 눈사람 자리("snowman"), 떡국(+소반) = 선물 자리("gift").
const NEWYEAR_PARTS: ThemePartInfo[] = [
  {
    // 양 털 색 (이민정, 2026-11-29). 트리 자리("tree")에 저장합니다. 얼굴 · 귀 · 다리는 늘 크림색이고 몸통 털만 바뀝니다.
    // 기본(green)은 모델 원래 색인 하얀 양입니다 (예전에 저장한 새해 스노우볼의 tree 값이 "green" 이라 id 를 그대로 씀).
    // 2027년은 정미년(붉은 양의 해)이라 붉은 양을 넣었습니다
    key: "tree",
    label: "양",
    options: [
      { id: "green", label: "하얀 양", color: "#F4EFE6" },
      { id: "red", label: "붉은 양", color: "#D9574E" },
      { id: "pink", label: "연분홍 양", color: "#F3C6C4" },
      { id: "cream", label: "금빛 양", color: "#F0D9A8" },
      { id: "sky", label: "하늘 양", color: "#C8DBEE" },
      { id: "lavender", label: "연보라 양", color: "#D9CBEC" },
      { id: "black", label: "검은 양", color: "#4B4B53" },
    ],
  },
  {
    key: "prop",
    label: "소품",
    options: [
      // 하나만 놓이는 짝끼리 붙여 둡니다 (아래 SAME_SPOT): 담장 · 소나무, 떡국 · 한과, 윷 · 제기팽이, 복조리 · 청사초롱 (이민정, 2026-11-30.
      // 소나무 · 한과 · 제기팽이 · 청사초롱 모델: scripts/blender/newyear_props2.py)
      { id: "snowman", label: "담장", color: "#4A4B52", icon: "/icons/prop-wall.svg" },
      { id: "pine", label: "소나무", color: "#2F6E4A", icon: "/icons/prop-pine.svg" },
      { id: "gift", label: "떡국", color: "#F5F1EA", icon: "/icons/prop-tteokguk.svg" },
      { id: "hangwa", label: "한과", color: "#D9863F", icon: "/icons/prop-hangwa.svg" },
      { id: "yut", label: "윷", color: "#6E4129", icon: "/icons/prop-yut.svg" },
      { id: "jegi", label: "제기팽이", color: "#CFA06A", icon: "/icons/prop-jegi.svg" },
      // 복조리는 바닥에 세우던 것을 양 뒤쪽 위의 줄에 복주머니와 번갈아 거는 모양으로 바꿨습니다 (같은 값 "bokjori" 를 그대로 씀)
      { id: "bokjori", label: "복조리", color: "#EAD3A0", icon: "/icons/prop-bokjori.svg" },
      { id: "lantern", label: "청사초롱", color: "#D23A3F", icon: "/icons/prop-lantern.svg" },
    ],
  },
  {
    key: "base",
    label: "받침대",
    // 한옥 기단(화강석 벽 · 회색 벽돌) 받침대의 돌 색 (이민정, 2026-11-29). 돌 그림에 이 색을 입혀 결 · 줄눈은 그대로 둡니다.
    // id 는 크리스마스 받침대와 같은 값을 써서, 예전에 저장한 받침대도 이 색들 중 하나로 보입니다. 기본(red)은 그림 원래 색(화강석)
    options: [
      { id: "red", label: "화강석", color: "#A9A7A3" },
      { id: "white", label: "미색", color: "#E4DACA" },
      { id: "wood", label: "황토", color: "#C9A27A" },
      { id: "pink", label: "분홍 사암", color: "#D8B2A7" },
      { id: "green", label: "청자", color: "#9DBDB0" },
      { id: "night", label: "청회색", color: "#8F9BB0" },
      { id: "black", label: "먹색", color: "#5D6067" },
    ],
  },
];

// 생일 스노우볼의 꾸미기: 케이크 색, 소품, 컨페티 색, 받침대 색을 고릅니다. (김미영 · 소품 · 컨페티: 이민정)
// 케이크 색은 트리 자리("tree")에 저장합니다. 케이크 색마다 아이싱 · 풍선 색이 함께 바뀝니다 (아래 BIRTHDAY_CAKES).
// 소품은 꽃 풍선(왼쪽) · 하트 풍선(오른쪽) · 선물 상자 또는 디저트(케이크 둘레) · 고깔모자(케이크 앞) · 가랜드(케이크 뒤 위)를 저마다 켜고 끕니다.
// 선물 상자와 디저트(컵케이크 · 마카롱)는 케이크 둘레의 같은 자리를 쓰므로 둘 중 하나만 놓입니다 (아래 toggleProp).
// 고깔모자 · 가랜드는 나중에 더한 것이라 처음에는 꺼져 있습니다 (이민정, 2026-11-29. 모델: scripts/blender/birthday_party.py) 크리스마스와 같은 소품 값("prop")에 저장합니다.
// 받침대는 모델 원래 색인 연보라가 기본이고, 나머지는 크리스마스 받침대와 같은 색입니다.
const BIRTHDAY_PARTS: ThemePartInfo[] = [
  {
    key: "tree",
    label: "케이크",
    options: [
      // 빈티지 케이크 톤 (이민정): 채도를 낮춘 차분한 색. id 는 DB 에 저장된 값이라 그대로 둡니다
      { id: "white", label: "바닐라", color: "#F4EADB" },
      { id: "pink", label: "로즈", color: "#EFC6C7" },
      { id: "sky", label: "파우더 블루", color: "#C9D9E8" },
      { id: "green", label: "민트", color: "#B3DCD1" },
      { id: "brown", label: "모카", color: "#C4A188" },
    ],
  },
  {
    key: "prop",
    label: "소품",
    options: [
      { id: "flowers", label: "꽃 풍선", color: "#E4D4F7", icon: "/icons/prop-flower-balloon.svg" },
      // 휴대폰에서 버튼 글자가 "하트 …" 로 잘리지 않게 붙여 씁니다 (이민정)
      { id: "hearts", label: "하트풍선", color: "#F7B6CF", icon: "/icons/prop-heart-balloon.svg" },
      { id: "gift", label: "선물", color: "#C8363D", icon: "/icons/prop-gift.svg" },
      // 선물 상자 대신 놓는 컵케이크 · 마카롱 (이민정, 2026-11-29. 모델: scripts/blender/birthday_desserts.py)
      { id: "desserts", label: "디저트", color: "#EC9FB5", icon: "/icons/prop-dessert.svg" },
      { id: "hats", label: "고깔모자", color: "#F2BFCB", icon: "/icons/prop-party-hat.svg" },
      { id: "garland", label: "가랜드", color: "#F3DCA6", icon: "/icons/prop-garland.svg" },
    ],
  },
  {
    // 컨페티 색 조합 (이민정). 크리스마스의 눈 색깔과 같은 자리("snow")에 저장합니다. 조각마다의 색은 components/stage/Confetti.tsx 의 PALETTES
    key: "snow",
    label: "컨페티",
    options: [
      { id: "white", label: "파스텔", color: "#DCC2EA" },
      { id: "gold", label: "샴페인 골드", color: "#EFCB7F" },
      { id: "blue", label: "민트 블루", color: "#A7D9D0" },
    ],
  },
  {
    key: "base",
    label: "받침대",
    // 빈티지 케이크와 어울리는 차분한 색 (이민정, 2026-11-29). id 는 크리스마스 받침대와 같은 값을 써서, 예전에 저장한 받침대도 이 색으로 보입니다
    options: [
      { id: "lavender", label: "라벤더", color: "#A9B7EE" },
      { id: "white", label: "아이보리", color: "#F3EBDD" },
      { id: "pink", label: "로즈", color: "#E7B5BC" },
      { id: "red", label: "체리", color: "#C9636F" },
      { id: "green", label: "민트", color: "#A6D4C7" },
      { id: "night", label: "파우더 블루", color: "#A9C1DD" },
      { id: "wood", label: "버터", color: "#EED7A1" }, // 파우더 블루 케이크의 버터 크림과 같은 계열
    ],
  },
];

// 생일 케이크 색마다의 짝: 케이크 몸통(body) · 흘러내린 아이싱과 조개 크림(icing) · 리본(ribbon) · 풍선(balloons).
// 풍선 색이 없으면 모델 원래 색(분홍)입니다. 은색 · 흰색 풍선은 어느 케이크에서나 같습니다. (김미영이 정한 짝, 2026-11-27)
// 빈티지 케이크 색 조합 (이민정, 2026-11-29): 몸통과 아이싱 · 조개 크림이 꼭 같은 계열일 필요는 없이, 빈티지 케이크처럼 두 색을 섞습니다
// (예: 민트 몸통에 분홍 크림). 리본(ribbon)과 풍선 전체(balloons: 꽃 풍선 · 하트 풍선)도 케이크마다 어울리는 색 조합으로 바뀝니다.
// 풍선은 색만 바뀌고 재질은 그대로입니다: 은박(silver) · 홀로그램 은박(rainbow, 보는 각도에 따라 색이 도는 막은 그대로) · 펄(pearl 흰 펄, pink 색 펄) · 꽃 가운데 공(center).
export type BalloonColors = { silver: string; rainbow: string; pearl: string; pink: string; center: string };
export const BIRTHDAY_CAKES: Record<string, { body: string; icing: string; ribbon: string; balloons: BalloonColors }> = {
  // 바닐라 + 버터 크림, 분홍 리본 · 샴페인 은박과 분홍 펄
  white: { body: "#F4EADB", icing: "#E7C796", ribbon: "#E3A6B4", balloons: { silver: "#F3E6CC", rainbow: "#F5D3DE", pearl: "#FFF8EE", pink: "#F2BFCB", center: "#E6B567" } },
  // 로즈 + 흰 크림, 짙은 로즈 리본 · 로즈골드 은박과 로즈 펄
  pink: { body: "#EFC6C7", icing: "#FBF2E8", ribbon: "#C98691", balloons: { silver: "#F6DEDF", rainbow: "#F0C6D4", pearl: "#FFF4F1", pink: "#E3A0AB", center: "#F0D3A0" } },
  // 파우더 블루 + 버터 옐로 크림 · 하늘빛 은박과 버터 옐로 펄
  sky: { body: "#C9D9E8", icing: "#F2DBA8", ribbon: "#EFC27A", balloons: { silver: "#E3ECF7", rainbow: "#C8D8F3", pearl: "#FFFBF1", pink: "#F3DCA6", center: "#EDBE72" } },
  // 민트 + 분홍 크림, 흰 리본 · 민트 은박과 분홍 펄
  green: { body: "#B3DCD1", icing: "#EBA4B0", ribbon: "#F4F0EA", balloons: { silver: "#DDF1EB", rainbow: "#BDE5DA", pearl: "#FFF7F8", pink: "#EFAEBA", center: "#E99AA8" } },
  // 모카 + 크림, 분홍 리본 · 샴페인 은박과 라테 펄
  brown: { body: "#C4A188", icing: "#F5E8D6", ribbon: "#E8B3B9", balloons: { silver: "#EFDFCC", rainbow: "#EACDC4", pearl: "#FBF1E4", pink: "#E3B0B5", center: "#C69479" } },
};
export const birthdayCake = (theme: GlobeTheme) => BIRTHDAY_CAKES[theme.tree] ?? BIRTHDAY_CAKES.white;

// 그 주제의 꾸미기 화면에 보일 선택지
export const themeParts = (kind: GlobeKind): ThemePartInfo[] => (kind === "newyear" ? NEWYEAR_PARTS : kind === "birthday" ? BIRTHDAY_PARTS : THEME_PARTS);

// kind 를 넘기면 그 주제의 선택지에서 먼저 찾습니다 (생일 스노우볼의 케이크 · 받침대 색)
export function themeOption(part: ThemePart, id: string, kind?: GlobeKind): ThemeOption {
  const own = kind ? themeParts(kind).find((p) => p.key === part)?.options.find((o) => o.id === id) : undefined;
  if (own) return own;
  const options = THEME_PARTS.find((p) => p.key === part)!.options;
  return options.find((o) => o.id === id) ?? options[0];
}

// 소품은 저마다 켜고 끕니다. 크리스마스 스노우볼은 네 가지를 함께 놓을 수 있습니다. (루돌프 · 과자집 추가, 네 가지 함께 놓기: 이민정)
//  - 눈사람("snowman") · 선물 상자("gift"): 앞쪽 제자리(눈사람 자리 · 선물 자리)에 놓입니다.
//    선물 상자는 트리 뒤쪽에도 작은 묶음이 하나 더 놓입니다 (SnowGlobeGlb.tsx 의 BACK_GIFTS)
//  - 루돌프("reindeer") · 과자집("house"): 앞자리가 비어 있으면 거기에(루돌프는 눈사람 자리, 과자집은 선물 자리),
//    차 있으면 옆 · 뒤 자리에 놓입니다 (components/snowglobe/SnowGlobeGlb.tsx 의 GlobeExtras)
//  - 우체통("mailbox", 루돌프 대신) · 썰매("sleigh", 산타 대신): 우체통은 트리 왼쪽 옆(루돌프가 비켜 서는 자리), 썰매는 트리 오른쪽 옆(산타 자리)에
//    고정. 둘 다 바깥을 봅니다 (GlobeExtras2, 이민정). 썰매 자리를 비우려고 과자집이 비켜 서는 자리를 조금 더 뒤로 옮김 (HOUSE_ASIDE 88 → 100도)
//  - 산타("santa"): 트리 오른쪽 옆 제자리 (다른 소품과 겹치지 않음, 크리스마스만. components/snowglobe/SnowGlobeGlb.tsx 의 GlobeSanta, 이민정)
//  - 새해 스노우볼의 윷("yut") · 복조리("bokjori")는 저마다 따로 자리가 있습니다 (차명근)
//  - 생일 스노우볼의 꽃 풍선("flowers") · 하트 풍선("hearts") · 선물 상자("gift") · 디저트("desserts", 컵케이크 · 마카롱) · 고깔모자("hats") · 가랜드("garland") (이민정)
//  - 새해 스노우볼의 소나무("pine", 담장 대신) · 한과("hangwa", 떡국 대신, 같은 소반 위) · 제기팽이("jegi", 윷 대신, 멍석 위) ·
//    청사초롱("lantern", 복조리 대신, 양 뒤쪽 위의 줄) (components/snowglobe/SnowGlobeGlb.tsx 의 GlobeNewYearExtras, 이민정)
export type PropItem = "gift" | "snowman" | "reindeer" | "house" | "yut" | "bokjori" | "flowers" | "hearts" | "hats" | "garland" | "desserts" | "santa" | "sleigh" | "mailbox" | "pine" | "hangwa" | "jegi" | "lantern";
// 저장하는 값에 적는 순서 (새로 넣은 소품은 맨 뒤에 붙여, 예전에 저장한 값이 그대로 읽히게 합니다)
const PROP_ORDER: PropItem[] = ["snowman", "reindeer", "gift", "house", "yut", "bokjori", "flowers", "hearts", "hats", "garland", "desserts", "santa", "sleigh", "mailbox", "pine", "hangwa", "jegi", "lantern"];
// 생일 스노우볼에서 소품을 모두 끈 값. 예전 생일 스노우볼은 소품을 고를 수 없어 "none" 으로 저장되어 있었고
// 그때도 풍선 · 선물이 모두 보였으므로, 생일의 "none" 은 "모두 켬"으로 읽고, 정말 모두 끈 것은 이 값으로 저장합니다.
const BIRTHDAY_BARE = "bare";

// 놓인 소품 → 저장하는 값. 놓인 것을 위 순서대로 "+" 로 이어 적습니다 (예: "reindeer+house", "snowman+house", "bokjori").
// 예전부터 쓰던 값은 그대로입니다: 눈사람 + 선물 상자는 "both" 로 줄여 적고(예: "both+yut+bokjori", "both+reindeer+house"), 아무것도 없으면 "none".
function propValue(items: PropItem[]): string {
  const placed = PROP_ORDER.filter((item) => items.includes(item));
  const both = placed.includes("snowman") && placed.includes("gift");
  const names = both ? ["both", ...placed.filter((item) => item !== "snowman" && item !== "gift")] : placed;
  return names.join("+") || "none";
}

// 저장할 수 있는 값인지: 아는 소품만 위 순서대로 적혀 있어야 합니다 (같은 소품을 다시 적어 propValue 로 만든 값과 같은지 봄).
// 소품이 18가지라 값을 모두 만들어 두면 26만 가지가 넘어서, 만들어 두지 않고 그때그때 확인합니다
function isPropValue(prop: unknown): prop is string {
  if (typeof prop !== "string") return false;
  if (prop === "none" || prop === BIRTHDAY_BARE) return true;
  const items = prop.split("+").flatMap((item) => (item === "both" ? ["snowman", "gift"] : [item]));
  if (!items.every((item) => (PROP_ORDER as string[]).includes(item))) return false;
  return propValue(items as PropItem[]) === prop;
}

// 저장된 값 → 놓인 소품. 모르는 값은 예전처럼 둘 다(눈사람 + 선물 상자)로 봅니다.
function propItems(prop: string): PropItem[] {
  if (prop === "none" || prop === BIRTHDAY_BARE) return [];
  if (!isPropValue(prop)) return ["snowman", "gift"];
  return prop.split("+").flatMap((item) => (item === "both" ? ["snowman", "gift"] : [item])) as PropItem[];
}

// 소품 값에 이 소품이 들어 있는지
export const hasProp = (prop: string, item: PropItem) => propItems(prop).includes(item);

// 하나만 놓이는 소품 짝. 하나를 켜면 다른 하나는 꺼집니다
//  - 생일: 케이크 둘레의 선물 상자 ↔ 디저트 (같은 자리)
//  - 크리스마스: 눈사람 ↔ 과자집, 루돌프 ↔ 우체통, 산타 ↔ 썰매. 캐릭터(눈사람 · 루돌프 · 산타)는 함께 놓을 수 있고, 선물 상자는 짝 없이 따로
//    (예전에 눈사람 · 과자집을 같이 켜 둔 스노우볼은 그대로 읽어서 둘 다 보입니다. 서로 다른 자리라 겹치지 않음)
//  - 새해: 담장 ↔ 소나무, 떡국 ↔ 한과 (같은 소반), 윷 ↔ 제기팽이, 복조리 ↔ 청사초롱 (같은 줄) (이민정)
// 같은 값("gift" · "snowman")이 주제마다 다른 소품이라 짝도 주제마다 따로 적습니다
const SAME_SPOT: Record<GlobeKind, Partial<Record<PropItem, PropItem>>> = {
  christmas: { snowman: "house", house: "snowman", reindeer: "mailbox", mailbox: "reindeer", santa: "sleigh", sleigh: "santa" },
  birthday: { gift: "desserts", desserts: "gift" },
  newyear: { snowman: "pine", pine: "snowman", gift: "hangwa", hangwa: "gift", yut: "jegi", jegi: "yut", bokjori: "lantern", lantern: "bokjori" },
};

// 소품 하나를 켜거나 끈 뒤의 소품 값. 다른 소품은 그대로입니다 (같은 자리를 쓰는 짝만 서로 바꿔 끼웁니다, 위 SAME_SPOT).
// kind: 생일 스노우볼에서 모두 끄면 "none" 대신 "bare" 로 저장합니다 (위 BIRTHDAY_BARE 참고)
export function toggleProp(prop: string, item: PropItem, kind?: GlobeKind): string {
  const items = propItems(prop);
  const rival = kind ? SAME_SPOT[kind][item] : undefined;
  const next = propValue(items.includes(item) ? items.filter((other) => other !== item) : [...items.filter((other) => other !== rival), item]);
  return kind === "birthday" && next === "none" ? BIRTHDAY_BARE : next;
}

export const themeColor = (theme: GlobeTheme, part: ThemePart) => themeOption(part, theme[part], theme.kind).color;

// 고른 트리 색에 어울리는 나무 기둥 색. 기본 트리는 모델 원래 색을 쓰므로 undefined 입니다.
export const trunkColor = (theme: GlobeTheme) => themeOption("tree", theme.tree).trunk;

// DB 에서 읽은 값(모양을 믿을 수 없음)을 안전한 테마로 바꿉니다.
export function parseTheme(value: unknown): GlobeTheme {
  const source = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  const kind = toKind(source.kind);
  // 생일 스노우볼은 선택지(케이크 · 받침대 색)와 기본값이 따로 있습니다
  const theme = kind === "birthday" ? defaultTheme(kind) : { ...DEFAULT_THEME, kind };
  const own = kind === "christmas" ? [] : themeParts(kind); // 생일 · 새해는 저마다의 선택지(새해: 양 색 · 받침대 색)
  for (const part of THEME_PARTS) {
    const id = source[part.key];
    const options = own.find((p) => p.key === part.key)?.options ?? part.options;
    const known = part.key === "prop" ? isPropValue(id) : options.some((o) => o.id === id);
    if (typeof id === "string" && known) theme[part.key] = id;
  }
  // 예전 생일 스노우볼("none")은 풍선 · 선물이 모두 보이던 그대로 읽습니다
  if (kind === "birthday" && theme.prop === "none") theme.prop = BIRTHDAY_PROPS;
  return theme;
}

// 친구가 다는 오너먼트 색 6가지 (와이어프레임 11 "모양 6개" 자리).
// 모양은 3D 모델(이민정)과 api(addOrnament 의 shape)가 준비되면 추가합니다.
// color 는 DB 에 저장하는 값이라 바꾸지 않습니다 (이미 달린 오너먼트가 이 값으로 저장되어 있음).
// 3D 오너먼트의 실제 모습은 이 순서대로 정해집니다 (components/snowglobe/OrnamentGlb.tsx): 빨강, 금색, 빨강 + 금색, 파랑, 초록, 분홍.
// 화면에 보이는 색 버튼은 아래 ornamentSwatch 가 그 모습에 맞춰 그립니다 (이민정).
export const ORNAMENT_OPTIONS: ThemeOption[] = [
  { id: "red", label: "빨강", color: "#C8363D" },
  { id: "gold", label: "금색", color: "#F2C46D" },
  { id: "snow", label: "빨강과 금색", color: "#F5F1EA" },
  { id: "sky", label: "파랑", color: "#8FB8E8" },
  { id: "pine", label: "초록", color: "#3C8E63" },
  { id: "rose", label: "분홍", color: "#E58FA8" },
];

// 저장된 색이 몇 번째 선택지인지. 목록에 없는 색(예전 데이터 · 샘플)은 가장 가까운 색을 따릅니다.
// 3D 쪽과 같은 답이 나오도록, 3D 가 쓰는 방식(빛의 세기로 바꾼 값)으로 거리를 잽니다.
function channels(hex: string): [number, number, number] {
  const value = hex.replace("#", "");
  const full = value.length === 3 ? [...value].map((c) => c + c).join("") : value;
  const linear = (index: number) => {
    const c = parseInt(full.slice(index, index + 2), 16) / 255;
    if (Number.isNaN(c)) return 0;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return [linear(0), linear(2), linear(4)];
}
export function ornamentOptionIndex(color: string): number {
  const [r, g, b] = channels(color);
  let best = 0;
  let bestGap = Infinity;
  ORNAMENT_OPTIONS.forEach((option, index) => {
    const [or, og, ob] = channels(option.color);
    const gap = (or - r) ** 2 + (og - g) ** 2 + (ob - b) ** 2;
    if (gap < bestGap) {
      bestGap = gap;
      best = index;
    }
  });
  return best;
}

// 생일 케이크 토핑(크림 · 사탕 · 별 젤리)의 색 (이민정). 고르는 것은 같은 6가지 선택지(저장 값은 ORNAMENT_OPTIONS 그대로)이고,
// 생일 토핑일 때만 크리스마스 색 대신 빈티지 케이크와 어울리는 차분한 디저트 색으로 그립니다. stripe 가 있으면 두 색 줄무늬입니다.
// 케이크 색 조합(BIRTHDAY_CAKES)에 쓰인 색과 같은 계열로 맞췄습니다: 분홍 크림 · 흰 크림 · 버터 옐로 · 민트, 그리고 풍선과 어울리는 라벤더 (이민정, 2026-11-29)
// 어느 케이크에 올려도 한 가지는 케이크와 같은 계열, 나머지는 어울리는 포인트 색이 됩니다.
export const BIRTHDAY_TOPPING_LOOKS: { label: string; color: string; stripe?: string }[] = [
  { label: "딸기", color: "#E8879A" },
  { label: "바닐라", color: "#F4E1BA" },
  { label: "체리", color: "#D9848F" }, // 생일에서는 고르는 버튼에서 빠지는 자리 (예전 줄무늬, BIRTHDAY_HIDDEN_OPTION)
  { label: "레몬", color: "#EEC254" },
  { label: "민트", color: "#73C2AC" },
  { label: "라벤더", color: "#B49BDD" }, // 풍선의 홀로그램 은박과 어울리는 연보라
];
// 생일 토핑 고르기에서 빼는 선택지 (크리스마스의 "빨강과 금색" 자리 = 줄무늬). 예전에 이 색으로 단 토핑은 체리색으로 보입니다
export const BIRTHDAY_HIDDEN_OPTION = "snow";
// 그 주제에서 고를 수 있는 색 선택지. 새해 장식(복주머니 · 방패연 · 노리개)도 줄무늬 자리를 뺍니다 (이민정, 2026-11-29).
// 예전에 이 색으로 단 새해 장식은 그대로 짙은 빨강 + 금색 끈으로 보입니다
export const ornamentOptionsFor = (kind?: GlobeKind) =>
  kind === "birthday" || kind === "newyear" ? ORNAMENT_OPTIONS.filter((o) => o.id !== BIRTHDAY_HIDDEN_OPTION) : ORNAMENT_OPTIONS;

// 색 선택지의 이름 (생일은 토핑 색 이름)
export const ornamentOptionLabel = (option: ThemeOption, kind?: GlobeKind) =>
  kind === "birthday" ? (BIRTHDAY_TOPPING_LOOKS[ORNAMENT_OPTIONS.indexOf(option)]?.label ?? option.label) : option.label;

// 색 버튼 · 메시지 카드의 색 점에 보여 줄 색. 3D 오너먼트의 모습에 맞춥니다 (비어 있으면 저장된 색 그대로)
const ORNAMENT_SWATCHES: (string | [string, string] | undefined)[] = [
  undefined, // 빨강
  "#DDB04E", // 금색
  ["#B3101D", "#DDB04E"], // 빨강 + 금색 줄무늬
  "#7FA8F0", // 파랑
];

// 색 버튼 · 색 점의 CSS 배경. shine: 왼쪽 위에 흰 빛을 얹습니다 (색 버튼). kind 가 생일이면 토핑 색으로
export function ornamentSwatch(color: string, shine = false, kind?: GlobeKind): string {
  const topping = kind === "birthday" ? BIRTHDAY_TOPPING_LOOKS[ornamentOptionIndex(color)] : undefined;
  const look = topping ? (topping.stripe ? ([topping.color, topping.stripe] as [string, string]) : topping.color) : ORNAMENT_SWATCHES[ornamentOptionIndex(color)];
  const base = Array.isArray(look)
    ? `repeating-linear-gradient(135deg, ${look[0]} 0 14%, ${look[1]} 14% 28%)`
    : (look ?? color);
  if (!shine) return base;
  if (Array.isArray(look)) return `radial-gradient(circle at 35% 30%, rgb(255 255 255 / 0.5), transparent 45%), ${base}`;
  return `radial-gradient(circle at 35% 30%, rgb(255 255 255 / 0.7), ${base} 45%)`;
}
