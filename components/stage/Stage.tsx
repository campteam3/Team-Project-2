"use client";

// 모든 화면의 공통 틀 (DESIGN.md 4장)
//   뒤: 화면 전체 3D 무대 (마을 + 스노우볼)
//   앞: 위쪽 띠(전체 화면 · 소리 · 흔들기 버튼) + 제목, 아래쪽 안내 문구 + 도크
// UI 는 위쪽 띠와 아래쪽에만 두고, 스노우볼 위에 겹치지 않습니다.

import Celebrate from "./Celebrate";
import dynamic from "next/dynamic";
import { usePathname, useRouter } from "next/navigation";
import { IS_AIT } from "@/lib/ait";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";

import type { Ornament } from "@/lib/api";
import { KIND_EDGE, type GlobeKind, type GlobeTheme } from "@/lib/theme";
import { isBgmOn, isBgmOnServer, setBgmKind, subscribeBgm, toggleBgm } from "@/lib/bgm";
import { saveGlobeImage } from "@/lib/save-image";
import { Button, IconButton } from "@/components/ui/Button";
import type { IconName } from "@/components/ui/Icons";
import SavedImage from "./SavedImage";
import StageFallback from "./StageFallback";
import type { GlobeLayout } from "./StageScene";

// 이 탭에서 사이트 안의 다른 화면으로 옮겨 간 적이 있는지. 링크로 바로 들어온 화면에서 뒤로 가기를 누르면
// 브라우저 뒤로 가기는 사이트 밖(카카오톡 등)으로 나가므로, 그때는 홈으로 보냅니다 (차명근)
let lastPath: string | null = null;
let movedInSite = false;

// 소리 버튼 (차명근 연결): 배경 음악을 켜고 끕니다. 재생은 lib/bgm.ts 가 맡습니다.
const SHOW_SOUND = true;

// 흔들기 버튼(오른쪽 위): 주제마다 흔들면 일어나는 일이 달라서 그림과 이름도 다릅니다 (이민정)
const SHAKE_BUTTON: Record<GlobeKind, { icon: IconName; label: string }> = {
  christmas: { icon: "snowflake", label: "눈 내리기" },
  birthday: { icon: "party-popper", label: "폭죽 터뜨리기" },
  newyear: { icon: "fireworks", label: "불꽃놀이 터뜨리기" },
};

// 불러오는 동안에는 Stage 가 대체 화면(흐린 스노우볼 그림)을 위에 덮어 두므로, 여기서는 아무것도 그리지 않습니다.
const StageScene = dynamic(() => import("./StageScene"), { ssr: false, loading: () => null });

// 이 탭에서 스노우볼이 한 번이라도 다 그려졌는지. 그 뒤에 다른 화면으로 옮겨 갈 때는 이미 받아 둔 것이라
// 금방 그려지므로, 흐린 그림을 다시 덮지 않습니다 (또렷한 스노우볼이 흐려졌다 돌아오는 깜박임을 막음).
let sceneShownOnce = false;

// 스노우볼은 제목과 아래쪽 UI 사이 빈 공간(위아래 24px 여백)을 꽉 채울 만큼 크게 그립니다.
// height 는 상한 역할만 하고, 실제 크기는 빈 공간과 화면 너비 중 좁은 쪽에 맞춰집니다 (StageScene 의 getSafeArea).
const DESKTOP: GlobeLayout = { height: 0.9, centerFromTop: 0.45 };
const MOBILE: GlobeLayout = { height: 0.9, centerFromTop: 0.46 };
// 사진 찍기 화면: 제목 · 도크가 없으므로 화면 위 끝부터 아래쪽 안내 · 저장 버튼 사이를 채웁니다 (이민정)
const PHOTO: GlobeLayout = { height: 0.9, centerFromTop: 0.47 };
const PHOTO_HINT = "드래그로 각도를, 스크롤로 크기를 맞춰 보세요";
const PHOTO_HINT_MOBILE = "돌리고, 두 손가락으로 확대해 보세요";

// 화면 키보드 높이: 한 번 올라온 뒤에는 그 값을 기억해 다음에 미리 맞춥니다. 처음에는 어림값을 씁니다.
const KEYBOARD_GUESS = 300;
const KEYBOARD_KEY = "snowglobe:keyboard";
let lastKeyboard = 0;
// 화면 키보드가 없는 기기 (차명근): PC 브라우저의 휴대폰 모드(F12)는 손가락 입력을 흉내 내서 위의 예상이 켜지는데,
// 키보드는 올라오지 않아 입력칸만 1.2초 동안 위로 튀었다가 돌아옵니다. 그래서
//  - Windows 에서는 처음부터 예상하지 않습니다 (휴대폰 모드여도 운영체제 이름은 Windows 로 남습니다)
//  - 그 밖의 기기도, 예상했는데 키보드가 올라오지 않은 적이 있으면 기억해 두고 다음부터 예상하지 않습니다
//    (맥의 휴대폰 모드, 블루투스 키보드를 쓰는 태블릿 등). 키보드가 실제로 올라오면 기억을 지우고 다시 예상합니다.
// 예상하지 않아도 키보드가 실제로 올라오면 그때 맞추므로, 화면이 가려지지는 않습니다.
const NO_KEYBOARD_KEY = "snowglobe:no-keyboard";
// 키보드 위에 떠 있는 줄(이전 · 다음 · 완료)처럼 입력칸을 가리는 높이. 브라우저가 화면을 민 만큼으로 알아냅니다.
let keyboardClear = 0;

const HINT_PILL =
  "max-w-full rounded-full bg-hint px-4 py-1.5 text-center text-[15px] font-medium text-ink shadow-[0_4px_12px_rgba(0,0,0,0.35)] backdrop-blur-sm";

type MotionPermission = { requestPermission?: () => Promise<"granted" | "denied"> };

export type StageProps = {
  theme: GlobeTheme;
  ornaments?: (Pick<Ornament, "id" | "color"> & { shape?: string })[];
  title: string;
  celebrate?: number; // 1 이상이면 스노우볼이 다 그려진 뒤 축하 종이 조각이 한 번 흩날립니다. 값을 늘리면 다시 흩날립니다 (가득 찬 스노우볼, 김미영)
  subtitle?: string; // "\n" 을 넣으면 그 자리에서 줄을 바꿉니다
  display?: boolean; // 오프닝처럼 큰 제목
  hint?: string;
  hintMobile?: string;
  plate?: ReactNode; // 받침대 명판에 붙일 내용 (닉네임 입력칸처럼 누르거나 적는 것)
  plateText?: string; // 받침대 명판에 새길 이름. 3D 명판 면에 그려져 스노우볼과 함께 돕니다 (plate 가 있으면 plate 가 먼저)
  pin?: ReactNode; // 오너먼트 하나 위에 띄울 내용 (예시 말풍선)
  pinKey?: number; // 바뀔 때마다 앞쪽 오너먼트를 새로 고릅니다
  pinId?: string; // 말풍선을 붙일 오너먼트를 직접 정할 때
  scene?: ReactNode; // 주면 스노우볼 대신 이 3D 장면을 무대에 그립니다 (기념 메시지의 "오너먼트 하나만 크게", FEEDBACK F1, 차명근)
  morePinIds?: string[]; // 같은 말풍선(pin)을 더 붙일 오너먼트들 (친구가 먼저 단 내 오너먼트, FEEDBACK A6)
  highlightId?: string; // 빛나게 보여 줄 오너먼트
  onSelectOrnament?: (id: string) => void; // 오너먼트를 눌렀을 때 (주인 화면)
  extraShake?: number; // 바깥에서 눈을 날리고 싶을 때 이 값을 늘립니다 (예: 스노우볼 열기)
  preloadKinds?: GlobeKind[]; // 지금 스노우볼이 다 그려진 뒤, 이 주제들의 모델을 뒤에서 미리 받아 둡니다 (첫 화면의 주제 바꾸기를 빠르게, 이민정)
  arrivingId?: string; // 지금 막 달리는 오너먼트
  heldId?: string; // 손에 든 오너먼트: 이것만 화면 가운데에 크게 띄우고 스노우볼은 화면 아래로 내려 둡니다 (마음 달기 2단계, 이민정)
  focusId?: string; // 이 오너먼트가 정면에 오도록 스노우볼을 돌립니다
  focusZoom?: boolean; // focusId 의 오너먼트 쪽으로 확대합니다. 다시 줄일 수 있습니다 (주인이 메시지를 읽을 때, 이민정)
  lockFront?: boolean;
  holdGlobe?: boolean; // 스노우볼을 직전 크기 · 자리에 그대로 두고, 아래쪽 UI 가 그 위로 올라오게 합니다 (12 메시지 쓰기)
  liftOnKeyboard?: boolean; // 화면 키보드가 올라오면 스노우볼을 줄이거나 제목을 숨기지 않고, 화면 전체(제목 · 스노우볼 · 입력 카드)를 그대로 위로 올려 카드가 키보드 바로 위에 오게 합니다 (로그인, 김미영)
  layout?: { desktop?: Partial<GlobeLayout>; mobile?: Partial<GlobeLayout> };
  children?: ReactNode; // 아래쪽: 도크 · 버튼
  topLeft?: ReactNode; // 왼쪽 위 (PC 는 전체 화면 버튼 바로 아래): 스노우볼 고르기 버튼
  // 홈이 아닌 화면(topLeft 가 없는 화면)에서는 그 자리에 뒤로 가기 버튼이 생깁니다 (차명근).
  // onBack 을 주면 그 동작(예: 한 단계 앞으로)을, 안 주면 이 사이트 안에서 온 곳으로 돌아가고, 링크로 바로 들어왔으면 홈으로 갑니다.
  onBack?: () => void;
  below?: ReactNode; // 도크 아래 작은 글자 링크
  // 값을 주면 위쪽에 "사진 찍기" 버튼이 생깁니다. 저장할 파일 이름으로 씁니다 (FEEDBACK E4, 차명근).
  // 누르면 사진 찍기 화면이 열려, 각도 · 크기를 맞춘 뒤 저장합니다 (이민정)
  saveAs?: string;
  onNotice?: (message: string) => void; // 저장 결과 알림을 띄울 함수 (화면의 useNotice 에서 받은 say)
  notice?: string; // 잠깐 뜨는 알림 ("링크를 복사했어요"). 안내 알약 자리에 같은 모양으로 뜹니다 (useNotice). 알림을 쓰는 화면은 없을 때 "" 를 넘깁니다
};

function supportsWebGL() {
  try {
    const canvas = document.createElement("canvas");
    return !!(canvas.getContext("webgl2") || canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

export default function Stage(props: StageProps) {
  const { theme, ornaments, title, celebrate = 0, subtitle, display, hint, hintMobile, plate, plateText, pin, pinKey, pinId, morePinIds, highlightId, arrivingId, heldId, focusId, focusZoom, lockFront, holdGlobe, liftOnKeyboard, children, topLeft, onBack, below, notice, saveAs, onNotice, onSelectOrnament, extraShake = 0, scene } = props;
  // 뒤로 가기 (홈이 아닌 화면의 왼쪽 위)
  const router = useRouter();
  const pathname = usePathname();
  useEffect(() => {
    if (pathname !== lastPath) {
      if (lastPath !== null) movedInSite = true;
      lastPath = pathname;
    }
  }, [pathname]);
  const goBack = () => {
    if (onBack) return onBack();
    if (movedInSite && window.history.length > 1) router.back();
    else router.push("/");
  };
  // 앱인토스 번들: 토스 네비게이션 바에 뒤로 가기가 있어서 이 화면의 뒤로 가기 버튼은 숨깁니다(둘이 함께 보이면 안 됨).
  // 단계가 있는 화면(onBack)에서는 토스의 뒤로 가기가 한 단계 앞으로 가게 이어 줍니다.
  const onBackRef = useRef(onBack);
  useEffect(() => {
    onBackRef.current = onBack;
  }, [onBack]);
  const stepBack = !!onBack;
  useEffect(() => {
    if (!IS_AIT || !stepBack) return;
    let off = () => {};
    void import("@/lib/ait-sdk").then(({ onTossBack }) => {
      off = onTossBack(() => onBackRef.current?.());
    });
    return () => off();
  }, [stepBack]);
  const hasScene = !!scene;
  // 명판에 새길 이름은 3D 명판 면에 직접 그립니다 (FEEDBACK B4: 글자가 명판에 붙어 함께 돌게).
  // 같은 글자를 보이지 않게 화면에도 두어 명판이 아래쪽 UI 와 겹치지 않게 재는 데 쓰고, 3D 를 못 쓰는 기기에서는 이 글자를 보여 줍니다.
  const engraved = !plate && !!plateText;
  const plateContent =
    plate ?? (plateText ? <span className="plate-text pointer-events-none text-[15px] font-bold text-night-900">{plateText}</span> : undefined);
  const [webgl, setWebgl] = useState<boolean | null>(null);
  // 첫 접속: 3D 가 다 그려질 때까지 대체 화면을 위에 덮어 두었다가(cover), 준비되면 서서히 걷어 냅니다.
  const [sceneReady, setSceneReady] = useState(false);
  const [cover, setCover] = useState(() => !sceneShownOnce);
  const onSceneReady = useCallback(() => {
    sceneShownOnce = true;
    setSceneReady(true);
  }, []);
  const [mobile, setMobile] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  // 스노우볼을 만지기 시작하면(돌리기 · 확대) 안내 문구를 흐리게 물려, 받침대와 명판을 가리지 않게 합니다 (FEEDBACK A4).
  // 어느 안내 문구에서 물렸는지 기억해서, 문구가 바뀌면(다음 단계) 다시 보입니다.
  const [quietHint, setQuietHint] = useState<string | null>(null);
  // 사진 찍기 화면 (이민정): 제목 · 도크를 숨기고 스노우볼만 남겨, 각도 · 크기를 맞춘 뒤 저장합니다
  const [photo, setPhoto] = useState(false);
  const hintKey = photo ? "photo" : `${hint ?? ""}|${hintMobile ?? ""}`;
  const quiet = quietHint === hintKey;
  const [shakeSignal, setShakeSignal] = useState(0);
  const soundOn = useSyncExternalStore(subscribeBgm, isBgmOn, isBgmOnServer); // 배경 음악을 켜 둔 상태인지
  // 이 화면의 스노우볼 주제에 맞는 곡으로 (홈에서 주제를 바꿀 때, 링크로 다른 주제의 스노우볼에 들어올 때 모두. 차명근)
  const bgmKind = theme.kind ?? "christmas";
  const shakeButton = SHAKE_BUTTON[bgmKind];
  useEffect(() => setBgmKind(bgmKind), [bgmKind]);
  // 화면 밖(아이폰 상태 표시줄 · 주소창 뒤)의 색을 이 주제의 배경 그림 가장자리 색으로 맞춥니다 (김미영).
  // 크리스마스 색으로 고정돼 있어, 새해 · 생일에서는 위아래에 남색 띠가 보였습니다. 값은 lib/theme.ts 의 KIND_EDGE.
  useLayoutEffect(() => {
    const edge = KIND_EDGE[bgmKind];
    const top = edge.top;
    const root = document.documentElement;
    root.style.setProperty("--color-night-sky-top", top);
    root.style.setProperty("--color-night-sky", edge.bottom);
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    const before = meta?.content;
    if (meta) meta.content = top;
    return () => {
      root.style.removeProperty("--color-night-sky-top");
      root.style.removeProperty("--color-night-sky");
      if (meta && before) meta.content = before;
    };
  }, [bgmKind]);
  const [saving, setSaving] = useState(false); // 이미지를 만드는 중인지
  const [savedUrl, setSavedUrl] = useState(""); // 화면에 띄울 저장용 이미지 (공유 창을 열 수 없는 휴대폰 브라우저에서만)
  const closeSaved = useCallback(() => setSavedUrl(""), []);

  const openPhoto = () => {
    setQuietHint(null); // 조작 안내를 다시 보여 줍니다
    setPhoto(true);
  };
  const closePhoto = useCallback(() => setPhoto(false), []);
  // Esc 로도 닫습니다 (저장용 이미지가 떠 있을 때는 그 창이 먼저 닫힙니다)
  useEffect(() => {
    if (!photo || savedUrl) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closePhoto();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [photo, savedUrl, closePhoto]);

  // 이미지로 저장 (FEEDBACK E4): 3D 무대에 지금 보이는 모습을 한 장으로 만듭니다 (lib/save-image.ts)
  const saveImage = async () => {
    const canvas = sceneEl.current?.querySelector("canvas");
    if (!canvas || !saveAs || saving) return;
    // 찍히는 순간 화면이 잠깐 밝아집니다 (사진에는 담기지 않습니다)
    if (!reducedMotion) flashEl.current?.animate([{ opacity: 0.55 }, { opacity: 0 }], { duration: 400, easing: "ease-out" });
    setSaving(true);
    const result = await saveGlobeImage(canvas, saveAs);
    setSaving(false);
    if (result.status === "downloaded") onNotice?.("이미지를 저장했어요");
    else if (result.status === "show") setSavedUrl(result.url);
    else if (result.status === "failed") onNotice?.("이미지를 만들지 못했어요. 다시 시도해 주세요");
  };
  const lastShake = useRef(0);
  const plateEl = useRef<HTMLDivElement>(null);
  const mainEl = useRef<HTMLElement>(null);
  const sceneEl = useRef<HTMLDivElement>(null);
  const fixedEl = useRef<HTMLDivElement>(null);
  const flashEl = useRef<HTMLDivElement>(null);
  const photoFootEl = useRef<HTMLDivElement>(null); // 사진 찍기 화면의 아래쪽 (안내 · 저장 버튼)
  const headerEl = useRef<HTMLElement>(null);
  const footerEl = useRef<HTMLElement>(null);
  const [keyboard, setKeyboard] = useState(false); // 휴대폰 화면 키보드가 올라와 있는지
  const hold = useRef(false);
  const heldArea = useRef<{ top: number; bottom: number; plateHalf: number; width: number } | null>(null);

  // 아래쪽 UI 가 바뀐 화면이 그려지기 전에 켜야, 바뀐 UI 로 빈 공간을 다시 재지 않습니다
  useLayoutEffect(() => {
    hold.current = !!holdGlobe;
  }, [holdGlobe]);
  // 키보드가 올라오면 화면 전체를 위로 올리는 화면 (로그인). 올라가 있는 동안에는 스노우볼의 크기 · 자리를 다시 재지 않습니다.
  // 키보드가 올라오는 순간 바로 옮기므로, 상태(state)가 아니라 그 자리에서 바로 켜는 값으로 둡니다 (아래 apply)
  const liftMode = useRef(false);
  const keyboardHold = useRef(false);
  useLayoutEffect(() => {
    liftMode.current = !!liftOnKeyboard;
    if (!liftOnKeyboard) keyboardHold.current = false;
  }, [liftOnKeyboard]);

  // 3D 장면이 매 프레임 묻는 "UI 사이 빈 공간" (제목 아래 끝 ~ 아래쪽 UI 위 끝, 3D 무대 위 끝에서부터 px)
  const getSafeArea = useCallback(() => {
    // 사진 찍기 화면: 제목이 없으므로 화면 위 끝부터, 아래쪽 안내 · 저장 버튼 위까지가 빈 공간입니다
    const shot = photoFootEl.current;
    if (shot) {
      const sceneTop = sceneEl.current?.getBoundingClientRect().top ?? 0;
      return { top: 0, bottom: shot.getBoundingClientRect().top - sceneTop, plateHalf: (plateEl.current?.offsetHeight ?? 0) / 2, width: window.innerWidth };
    }
    // 스노우볼을 그대로 두는 단계: 직전에 잰 빈 공간을 그대로 돌려줍니다 (화면 너비가 바뀌면 다시 잽니다)
    const held = heldArea.current;
    const holding = hold.current || keyboardHold.current;
    const head = headerEl.current?.getBoundingClientRect();
    const foot = footerEl.current?.getBoundingClientRect();
    const sceneTop = sceneEl.current?.getBoundingClientRect().top ?? 0;
    // 지금 보이는 빈 곳(제목 아래 ~ 아래쪽 UI 위). 스노우볼 크기를 그대로 두는 동안에도, 메시지를 읽을 때 오너먼트는 이 가운데에 놓습니다 (2026-12-01)
    const live = head && foot ? { focusTop: head.bottom - sceneTop, focusBottom: foot.top - sceneTop } : {};
    if (holding && held && held.width === window.innerWidth) return { ...held, ...live };
    if (!head || !foot) return null;
    const area = {
      top: head.bottom - sceneTop,
      bottom: foot.top - sceneTop,
      plateHalf: (plateEl.current?.offsetHeight ?? 0) / 2,
      width: window.innerWidth,
    };
    if (!holding) heldArea.current = area;
    return area;
  }, []);

  // 손에 든 오너먼트(heldId)를 띄울 빈 곳: 가운데의 px 좌표와 들어갈 수 있는 크기 (3D 무대 왼쪽 위에서부터, 이민정)
  // 넓은 화면은 메시지 카드에 가리지 않게 카드 왼쪽에 띄웁니다.
  // 휴대폰처럼 카드가 아래에 오는 화면은 빈 곳이 좁아 오너먼트가 너무 작아지므로, 고르던 화면(1단계)과 같은 크기 · 자리 그대로 두고
  // 카드가 그 위에 겹쳐 뜹니다 (null 을 돌려주면 무대가 기본 자리 · 크기를 씁니다).
  const getHandSpot = useCallback(() => {
    const stage = sceneEl.current?.getBoundingClientRect();
    const head = headerEl.current?.getBoundingClientRect();
    // 아래쪽 UI 는 화면 너비를 다 차지하는 상자라, 그 안의 실제 카드(입력 폼)를 찾아 잽니다. 없으면 아래쪽 UI 전체로 봅니다
    const box = (footerEl.current?.querySelector("form") ?? footerEl.current)?.getBoundingClientRect();
    if (!stage || !head || !box) return null;
    const GAP = 20;
    const above = box.top - head.bottom - GAP * 2; // 제목과 카드 사이의 높이
    const beside = box.left - stage.left - GAP * 2; // 카드 왼쪽의 너비
    // 카드 왼쪽에 실제로 넉넉한 자리가 있을 때(넓은 화면)만 옆에 띄웁니다.
    // 휴대폰에서 키보드가 올라오면 제목이 숨고 카드가 위로 올라가 above 가 음수가 되는데, 그때 beside(카드 왼쪽 여백, 음수)가
    // 더 커 보여 오너먼트가 화면 왼쪽 끝에 최소 크기(24px)로 붙던 문제가 있었습니다 (2026-12-01, 아이폰 제보). 휴대폰은 늘 기본 자리 · 크기로 둡니다
    if (beside >= 200 && beside > above) {
      // 카드 왼쪽: 카드 높이의 가운데보다 조금 위
      return { x: (stage.left + box.left) / 2 - stage.left, y: box.top + box.height * 0.42 - stage.top, size: Math.max(24, beside * 0.8) };
    }
    return null;
  }, []);

  // 화면 키보드 (FEEDBACK A2).
  // 아이폰은 키보드가 올라와도 화면 높이(dvh)가 그대로이고, 대신 보이는 영역이 입력칸 쪽으로 밀려 올라갑니다.
  // 그래서 보이는 영역(visualViewport)의 위치 · 높이를 읽어,
  //   - UI 층은 보이는 영역 안에 다시 맞추고 (--vv-top · --vv-h)
  //   - 3D 무대는 밀려 올라간 만큼 내려서 제자리에 보이게 합니다.
  // 키보드가 올라온 동안 main 에 data-kb 가 붙고, 덜 중요한 요소는 kb: 로 숨겨 자리를 만듭니다 (globals.css).
  useEffect(() => {
    const vv = window.visualViewport;
    const el = mainEl.current;
    if (!vv || !el) return;
    let width = vv.width;
    let full = vv.height; // 키보드가 없을 때의 높이
    let frame = 0;
    let open = false;
    let guessedAt = 0; // 키보드가 올라올 것을 미리 예상한 시각 (0: 예상 안 함, -1: 이번 입력칸에서는 다시 예상하지 않음)
    const coarse = window.matchMedia("(pointer: coarse)"); // 손가락으로 쓰는 기기
    const still = window.matchMedia("(prefers-reduced-motion: reduce)"); // 움직임 줄이기
    // 전에 이 기기에서 잰 키보드 높이가 있으면 처음부터 그 값으로 맞춥니다 (같은 화면 방향일 때만)
    if (!lastKeyboard) {
      try {
        const [w, h] = (localStorage.getItem(KEYBOARD_KEY) ?? "").split(":").map(Number);
        if (w === Math.round(width) && h > 120) lastKeyboard = h;
      } catch {
        // 읽지 못하면 어림값을 씁니다
      }
    }
    let noKeyboard = /^win/i.test(navigator.platform);
    if (!noKeyboard) {
      try {
        noKeyboard = localStorage.getItem(NO_KEYBOARD_KEY) === "1";
      } catch {
        // 읽지 못하면 예상합니다
      }
    }
    const rememberNoKeyboard = (value: boolean) => {
      noKeyboard = value;
      try {
        if (value) localStorage.setItem(NO_KEYBOARD_KEY, "1");
        else localStorage.removeItem(NO_KEYBOARD_KEY);
      } catch {
        // 저장하지 못해도 이번 화면에서는 기억합니다
      }
    };
    let touchedAt = -1e9; // 마지막으로 화면을 누른 시각과 누른 곳
    let touched: EventTarget | null = null;
    let realAt = 0; // 키보드가 실제로 다 올라온 것을 처음 본 시각
    let heldTop = 0; // 지금 UI 를 내려 둔 값
    let pulls = 0; // 이번에 키보드가 올라온 뒤 화면을 제자리로 되돌린 횟수
    let pulledAt = 0;
    let lifted = 0; // 화면 전체를 올리는 화면(liftOnKeyboard)에서 지금 UI · 무대를 옮겨 둔 값
    // 기기에서 값을 직접 볼 때: 주소 끝에 vvdebug 를 붙이면 화면 위쪽에 숫자가 보입니다 (예: /new?preview=1&vvdebug)
    let debug: HTMLElement | null = null;
    if (window.location.search.includes("vvdebug")) {
      debug = document.createElement("pre");
      debug.style.cssText = "position:fixed;left:4px;top:4px;z-index:99;margin:0;padding:4px 6px;background:#000c;color:#0f0;font:11px/1.3 monospace;pointer-events:none";
      el.appendChild(debug);
    }
    const apply = () => {
      frame = 0;
      if (Math.abs(vv.width - width) > 1) {
        width = vv.width; // 화면을 돌렸으면 다시 잽니다
        full = vv.height;
      }
      const zoomed = vv.scale > 1.01; // 페이지를 손가락으로 확대한 경우는 키보드가 아닙니다
      if (!zoomed) full = Math.max(full, vv.height);
      const active = document.activeElement;
      const typing = active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement;
      const now = performance.now();
      const real = typing && !zoomed && full - vv.height > 120; // 실제로 올라옴
      if (real) {
        guessedAt = 0;
        if (noKeyboard) rememberNoKeyboard(false); // 키보드가 실제로 올라오는 기기입니다
        if (Math.abs(lastKeyboard - (full - vv.height)) > 1) {
          lastKeyboard = full - vv.height;
          try {
            localStorage.setItem(KEYBOARD_KEY, `${Math.round(width)}:${Math.round(lastKeyboard)}`);
          } catch {
            // 저장하지 못해도 이번 화면에서는 기억합니다
          }
        }
      } else if (!typing) guessedAt = 0;
      else if (guessedAt > 0 && now - guessedAt > 1200) {
        guessedAt = -1; // 예상했지만 올라오지 않음 (블루투스 키보드, PC 의 휴대폰 모드 등)
        rememberNoKeyboard(true);
      }
      const wasOpen = open;
      open = real || (typing && guessedAt > 0);
      // 카드가 스노우볼 위에 떠 있는 단계(12 메시지 쓰기)에서는, 키보드가 올라올 때 카드가 한 번에 튀어 보이지 않게
      // 새 자리에서 서서히 나타나게 합니다. 얼마나 옮겨졌는지 알려고 옮기기 전 위치를 먼저 재 둡니다.
      const foot = footerEl.current;
      const fade = open && !wasOpen && hold.current && !!foot && !still.matches;
      const footBefore = fade ? foot.getBoundingClientRect().top : 0;
      // 처음 올라올 때는 바로 맞추고(브라우저가 화면을 밀기 전에 끝나야 함), 그 뒤 높이가 바뀌거나 내려갈 때는 부드럽게 움직입니다
      el.style.setProperty("--vv-t", open && !wasOpen ? "0ms" : "220ms");
      // 화면 전체를 올리는 화면: 제목 · 버튼을 숨기거나(data-kb) 스노우볼을 다시 재지 않고, 아래에서 통째로 올립니다
      const lift = liftMode.current;
      keyboardHold.current = open && lift;
      el.toggleAttribute("data-kb", open && !lift);
      if (open && !wasOpen) el.style.setProperty("--kb-clear", `${keyboardClear}px`);
      if (!real) realAt = 0;
      else if (!realAt) realAt = now;
      const settled = real && now - realAt > 500; // 키보드가 다 올라오고 자리를 잡은 뒤
      if (open) {
        // 1) 밀려 올라간 화면을 제자리로 되돌려 봅니다. UI 를 보이는 영역 안에 맞췄으므로 되돌려도 입력칸은 보입니다.
        //    (브라우저가 다시 밀어 올리면 서로 다투지 않게 횟수와 간격을 제한합니다)
        if (!settled && (vv.offsetTop > 1 || window.scrollY > 1) && pulls < 8 && now - pulledAt > 250) {
          pulls += 1;
          pulledAt = now;
          window.scrollTo(0, 0);
        }
        // 2) 그래도 밀려 있으면 그만큼 UI 와 무대를 내립니다.
        //    좌표 기준이 브라우저마다 달라서(보이는 영역 기준 / 화면 전체 기준), 화면에 고정된 기준점(fixedEl)으로 보정합니다.
        const origin = fixedEl.current?.getBoundingClientRect().top ?? 0;
        const pushed = Math.max(0, Math.round(vv.offsetTop + origin - el.getBoundingClientRect().top));
        // 3) 자리를 잡은 뒤 입력칸을 옮길 때 브라우저가 조금 미는 것은 그대로 둡니다 (되돌리면 서로 다퉈서 끊겨 보입니다).
        //    대신 밀린 만큼을 기억해 두었다가, 다음에 키보드가 올라올 때 아래 여백으로 미리 비워 밀리지 않게 합니다.
        const drift = pushed - heldTop;
        if (settled && Math.abs(drift) <= 120) {
          if (drift > 3) keyboardClear = Math.min(96, Math.max(keyboardClear, drift + 8));
        } else heldTop = pushed;
        // 아직 올라오는 중이면 지난번 키보드 높이(처음이면 어림값)로 미리 맞춥니다
        const height = real ? vv.height : Math.max(220, full - (lastKeyboard || KEYBOARD_GUESS));
        if (lift) {
          // 화면 전체 올리기: UI 층의 높이는 그대로 두고, 입력 카드의 아래 끝이 보이는 영역의 아래 끝(여백 12px)에 오도록
          // UI 층과 무대를 같은 만큼 올립니다. 카드가 이미 다 보이면 올리지 않습니다.
          const card = (foot?.querySelector("form") ?? foot)?.getBoundingClientRect();
          const natural = card ? card.bottom - el.getBoundingClientRect().top - lifted : 0; // 올리기 전 자리의 카드 아래 끝
          lifted = Math.min(heldTop, Math.round(heldTop + height - 12 - keyboardClear - natural));
          el.style.setProperty("--vv-top", `${lifted}px`);
          el.style.removeProperty("--vv-h");
        } else {
          el.style.setProperty("--vv-top", `${heldTop}px`);
          el.style.setProperty("--vv-h", `${Math.round(height)}px`);
        }
        if (fade && footBefore - foot.getBoundingClientRect().top > 8) {
          // 자리는 바로 옮기고(입력칸 위치가 처음부터 맞아야 브라우저가 화면을 밀지 않습니다) 새 자리에서 서서히 나타납니다.
          // 미끄러져 올라오게도 해 봤지만, 움직이는 도중 화면이 밀려 덜컥거렸습니다 (아이폰에서 김미영 확인)
          foot.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: "ease-out" });
        }
        // 키보드가 올라와 있는 동안에는 매 프레임 다시 잽니다 (앱 안 브라우저는 밀림이 바뀌어도 알려 주지 않을 때가 있습니다)
        frame = requestAnimationFrame(apply);
      } else {
        pulls = 0;
        heldTop = 0;
        lifted = 0;
        el.style.removeProperty("--kb-clear");
        el.style.removeProperty("--vv-top");
        el.style.removeProperty("--vv-h");
      }
      if (debug) {
        const origin = fixedEl.current?.getBoundingClientRect().top ?? 0;
        debug.textContent = `open ${open} guess ${guessedAt > 0} nokb ${noKeyboard} kb ${lastKeyboard.toFixed(0)} clear ${keyboardClear} held ${heldTop} pulls ${pulls}
vv top ${vv.offsetTop.toFixed(0)} h ${vv.height.toFixed(0)} full ${full.toFixed(0)}
scrollY ${window.scrollY.toFixed(0)} inner ${window.innerHeight}
main ${el.getBoundingClientRect().top.toFixed(0)} fixed ${origin.toFixed(0)}
--vv-top ${el.style.getPropertyValue("--vv-top") || "-"}`;
      }
      setKeyboard(open && !lift);
    };
    const queue = () => {
      if (!frame) frame = requestAnimationFrame(apply);
    };
    // 입력칸을 누른 바로 그 순간에 키보드 자리를 비워 둡니다.
    // 키보드가 다 올라온 뒤에 맞추면, 브라우저가 먼저 화면을 밀어 올렸다가 우리가 다시 옮겨서 두 번 움직여 끊겨 보입니다.
    const onFocusIn = (event: FocusEvent) => {
      const target = event.target;
      const input = target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;
      // 손가락으로 그 입력칸(또는 입력칸을 감싼 이름표)을 방금 누른 경우만 예상합니다.
      // 화면이 열리며 저절로 잡히는 초점은 키보드를 올리지 않습니다.
      const tapped =
        touched instanceof Node &&
        performance.now() - touchedAt < 700 &&
        (target === touched || !!(target as Element).closest("label")?.contains(touched));
      if (input && coarse.matches && !noKeyboard && !open && tapped) {
        guessedAt = performance.now();
        cancelAnimationFrame(frame);
        apply();
      } else queue();
    };
    const onTouch = (event: Event) => {
      touchedAt = performance.now();
      touched = event.target;
    };
    window.addEventListener("pointerdown", onTouch, true);
    window.addEventListener("pointerup", onTouch, true);
    vv.addEventListener("resize", queue);
    vv.addEventListener("scroll", queue);
    window.addEventListener("focusin", onFocusIn);
    window.addEventListener("focusout", queue);
    return () => {
      cancelAnimationFrame(frame);
      debug?.remove();
      vv.removeEventListener("resize", queue);
      vv.removeEventListener("scroll", queue);
      window.removeEventListener("pointerdown", onTouch, true);
      window.removeEventListener("pointerup", onTouch, true);
      window.removeEventListener("focusin", onFocusIn);
      window.removeEventListener("focusout", queue);
    };
  }, []);
  const pinEl = useRef<HTMLDivElement>(null);
  const morePinEls = useRef<(HTMLDivElement | null)[]>([]);

  const movePin = useCallback((x: number, y: number, visibility: number, slot = 0) => {
    const el = slot === 0 ? pinEl.current : morePinEls.current[slot - 1];
    if (!el) return;
    el.style.transform = `translate(${x}px, ${y}px) translate(-50%, calc(-100% - 10px))`;
    el.style.opacity = String(visibility);
  }, []);

  // 3D 장면이 알려 주는 명판 좌표에 명판 글자 · 입력칸을 옮깁니다
  const movePlate = useCallback((x: number, y: number, visibility: number, width: number) => {
    const el = plateEl.current;
    if (!el) return;
    // 명판 글자는 명판 너비(좌우 여백 제외)를 넘으면 "…"으로 잘립니다 (.plate-text)
    el.style.setProperty("--plate-w", `${Math.max(48, width - 16)}px`);
    el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
    el.style.opacity = String(visibility);
    el.style.pointerEvents = visibility > 0.6 ? "auto" : "none";
  }, []);

  const shake = useCallback(() => {
    const now = Date.now();
    if (now - lastShake.current < 600) return;
    lastShake.current = now;
    setShakeSignal((n) => n + 1);
  }, []);

  useEffect(() => {
    // 브라우저에서만 알 수 있는 값을 처음 한 번 읽습니다
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setWebgl(supportsWebGL());
    const small = window.matchMedia("(max-width: 767px)");
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      setMobile(small.matches);
      setReducedMotion(motion.matches);
    };
    sync();
    small.addEventListener("change", sync);
    motion.addEventListener("change", sync);
    return () => {
      small.removeEventListener("change", sync);
      motion.removeEventListener("change", sync);
    };
  }, []);

  // 휴대폰 흔들기. 아이폰은 화면을 눌렀다 뗄 때 "동작 및 방향 접근" 권한을 묻습니다. (FEEDBACK A3)
  // 아이폰 사파리는 손이 닿는 순간(pointerdown · touchstart)에는 권한 창을 띄워 주지 않고,
  // 눌렀다 뗀 동작(touchend · click)에서만 띄워 줍니다. 허용이든 거부든 답이 정해질 때까지 누를 때마다 다시 묻습니다.
  useEffect(() => {
    const onMotion = (e: DeviceMotionEvent) => {
      const a = e.acceleration ?? e.accelerationIncludingGravity;
      if (!a) return;
      const force = Math.hypot(a.x ?? 0, a.y ?? 0, a.z ?? 0);
      if (force > (e.acceleration ? 14 : 24)) shake();
    };
    const stopAsking = () => {
      window.removeEventListener("touchend", ask);
      window.removeEventListener("click", ask);
    };
    let asking = false; // 권한 창이 떠 있는 동안에는 다시 묻지 않습니다 (한 번 누르면 touchend 와 click 이 연달아 옵니다)
    function ask() {
      const Motion = (window as unknown as { DeviceMotionEvent?: MotionPermission }).DeviceMotionEvent;
      if (!Motion?.requestPermission) return stopAsking(); // 권한을 묻지 않는 기기(안드로이드 · PC)
      if (asking) return;
      asking = true;
      Motion.requestPermission()
        .then(stopAsking) // 허용 · 거부가 정해졌습니다. 거부해도 드래그와 눈 버튼으로 눈을 내릴 수 있습니다
        .catch(() => {
          // 브라우저가 이번 동작을 "누른 것"으로 인정하지 않았습니다. 다음에 누를 때 다시 묻습니다
        })
        .finally(() => {
          asking = false;
        });
    }
    if (hasScene) return; // 스노우볼이 없는 장면(기념 메시지)에서는 흔들기를 쓰지 않으므로 권한도 묻지 않습니다
    window.addEventListener("devicemotion", onMotion);
    window.addEventListener("touchend", ask);
    window.addEventListener("click", ask);
    return () => {
      window.removeEventListener("devicemotion", onMotion);
      stopAsking();
    };
  }, [shake, hasScene]);

  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen?.().catch(() => {});
  };

  const layout: GlobeLayout = photo
    ? PHOTO
    : mobile
      ? { ...MOBILE, ...props.layout?.mobile }
      : { ...DESKTOP, ...props.layout?.desktop };

  const mobileHint = hintMobile ?? hint;
  // 알림이 떠 있을 때는 항상 또렷하게, 안내만 있을 때는 스노우볼을 만지는 동안 흐리게
  const pillFade = `transition-opacity duration-400 ${quiet && !notice ? "opacity-0" : "opacity-100"}`;

  return (
    <main ref={mainEl} data-kb={keyboard ? "" : undefined} data-kind={bgmKind} className="relative h-dvh w-full overflow-hidden">
      {/* 화면에 고정된 기준점 (키보드에 밀린 정도를 잴 때 씁니다) */}
      <div ref={fixedEl} className="pointer-events-none fixed left-0 top-0 size-0" aria-hidden="true" />
      {/* 뒤: 3D 무대 + 무대를 따라다니는 명판 · 말풍선. 키보드에 밀려 올라간 만큼 내려 제자리에 보이게 합니다 */}
      <div
        ref={sceneEl}
        className="absolute inset-0 z-0 [translate:0_var(--vv-top,0px)]"
        onPointerDown={() => setQuietHint(hintKey)}
        onWheel={() => setQuietHint(hintKey)}
      >
      <div className="absolute inset-0 z-0">
        {webgl === false ? (
          scene ? (
            <StageFallback poster={false} kind={bgmKind} />
          ) : (
            <StageFallback plate={plateContent} kind={bgmKind} centerFromTop={layout.centerFromTop} height={layout.height} />
          )
        ) : webgl && scene ? (
          scene
        ) : webgl ? (
          <StageScene
            theme={theme}
            ornaments={ornaments}
            layout={layout}
            plateText={engraved ? plateText : undefined}
            onPlateMove={plateContent ? movePlate : undefined}
            pinKey={pinKey}
            pinId={pinId}
            morePinIds={pin ? morePinIds : undefined}
            // 사진 찍기 화면에서는 오너먼트 고르기 · 빛나기 · 방향 고정을 끕니다
            highlightId={photo ? undefined : highlightId}
            onSelectOrnament={photo ? undefined : onSelectOrnament}
            arrivingId={arrivingId}
            heldId={photo ? undefined : heldId}
            getHandSpot={heldId ? getHandSpot : undefined}
            focusId={photo ? undefined : focusId}
            focusZoom={focusZoom}
            getSafeArea={getSafeArea}
            onPinMove={pin && !photo ? movePin : undefined}
            lockFront={photo ? false : lockFront}
            photo={photo}
            shakeSignal={shakeSignal + extraShake}
            reducedMotion={reducedMotion}
            onReady={onSceneReady}
            preloadKinds={props.preloadKinds}
            covered={cover && !sceneReady}
          />
        ) : scene ? (
          <StageFallback poster={false} kind={bgmKind} />
        ) : null}
      </div>

      {/* 첫 접속 대체 화면: 주제에 맞는 배경 + 스노우볼 자리의 은은한 빛. 3D 가 다 그려지면 걷히며 스노우볼이 서서히 나타납니다 */}
      {!scene && webgl !== false && cover && (
        <div
          className={`pointer-events-none absolute inset-0 z-[7] transition-opacity duration-300 ease-soft ${sceneReady ? "opacity-0" : "opacity-100"}`}
          onTransitionEnd={() => sceneReady && setCover(false)}
        >
          <StageFallback message="스노우볼을 불러오고 있어요" kind={bgmKind} />
        </div>
      )}

      {/* 명판 글자 · 입력칸: 3D 받침대 명판 위치를 따라갑니다.
          명판이 입력칸일 때(닉네임 적기)는 아래쪽 입력 묶음보다 위에 둡니다. 큰 글자 · 짧은 화면에서 겹쳐도 명판을 누를 수 있게 (차명근) */}
      {plateContent && webgl && !scene && (
        <div ref={plateEl} className={`on-plate absolute left-0 top-0 ${plate ? "z-[11]" : "z-[5]"} opacity-0 will-change-transform ${engraved ? "invisible" : ""}`}>
          {plateContent}
        </div>
      )}

      {/* 예시 말풍선: 3D 오너먼트 위치를 따라갑니다 */}
      {pin && webgl && !scene && !photo && (
        <div ref={pinEl} className="pointer-events-none absolute left-0 top-0 z-[6] opacity-0 transition-opacity duration-400 will-change-transform">
          {pin}
        </div>
      )}
      {pin &&
        webgl &&
        !scene &&
        !photo &&
        morePinIds?.map((id, i) => (
          <div
            key={id}
            ref={(el) => {
              morePinEls.current[i] = el;
            }}
            className="pointer-events-none absolute left-0 top-0 z-[6] opacity-0 transition-opacity duration-400 will-change-transform"
          >
            {pin}
          </div>
        ))}
      </div>

      {/* 화면 위 · 아래 끝을 화면 밖 띠(아이폰 상태 표시줄 · 주소창 뒤)의 색으로 서서히 물들입니다 (김미영).
          아이폰은 그 띠에 한 가지 색만 칠해서, 색을 맞춰도 풍선 · 나뭇가지처럼 그림이 있는 곳에서는 경계가 띠처럼 보였습니다.
          휴대폰에서만 보이고, 저장하는 이미지에는 담기지 않습니다. 색은 위의 --color-night-sky-top · --color-night-sky */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-[7] h-16 bg-gradient-to-b from-night-sky-top to-transparent sm:hidden" aria-hidden="true" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[7] h-20 bg-gradient-to-t from-night-sky to-transparent sm:hidden" aria-hidden="true" />

      {/* 앞: UI */}
      {/* 사진 찍기 화면에서는 통째로 숨깁니다 (자리는 그대로 남겨, 닫으면 스노우볼이 제자리로 돌아옵니다) */}
      <div className={`pointer-events-none absolute inset-x-0 top-[var(--vv-top,0px)] z-10 flex h-[var(--vv-h,100%)] flex-col ${photo ? "invisible" : ""} [transition:height_var(--vv-t,0ms)_var(--ease-soft)] px-4 pb-[max(env(safe-area-inset-bottom),20px)] pt-4 kb:pb-[calc(0.75rem+var(--kb-clear,0px))] kb:pt-3 sm:px-8 sm:pb-8 sm:pt-8`}>
        {/* 전체 화면 버튼은 넓은 화면에서만 보입니다. 휴대폰은 이미 화면을 꽉 채우고, 아이폰은 전체 화면이 되지 않습니다 (FEEDBACK C6) */}
        {/* z-20: 왼쪽 위 스노우볼 고르기 목록이 펼쳐질 때 제목 위에 오게 합니다 (휴대폰에서 제목과 겹침, 차명근) */}
        <div className="pointer-events-auto absolute left-4 top-4 z-20 flex flex-col items-start gap-2 kb:hidden sm:left-8 sm:top-8">
          <IconButton icon="maximize" label="전체 화면" onClick={toggleFullscreen} className="max-sm:hidden" />
          {topLeft ?? (IS_AIT ? null : <IconButton icon="arrow-left" label="뒤로 가기" onClick={goBack} />)}
        </div>
        <div className="pointer-events-auto absolute right-4 top-4 flex gap-2 kb:hidden sm:right-8 sm:top-8">
          {saveAs && webgl && !scene && <IconButton icon="camera" label="사진 찍기" onClick={openPhoto} />}
          {SHOW_SOUND && (
            <IconButton
              icon={soundOn ? "volume" : "volume-off"}
              label={soundOn ? "소리 끄기" : "소리 켜기"}
              aria-pressed={soundOn}
              onClick={toggleBgm}
            />
          )}
          {/* 스노우볼이 없는 장면(scene)에서는 흔들기 버튼을 숨깁니다 */}
          {!scene && <IconButton icon={shakeButton.icon} label={shakeButton.label} onClick={shake} />}
        </div>

        {/* 스노우볼이 보이기 시작한 뒤에 흩날려야 눈에 들어옵니다 (불러오는 동안 먼저 떨어져 버리지 않게) */}
        {celebrate > 0 && sceneReady && <Celebrate key={celebrate} />}

        {/* 키보드가 올라오면 제목은 접어 둡니다 (자리는 남겨 스노우볼 위치 계산에 씁니다) */}
        <header ref={headerEl} key={title} className="mx-auto mt-14 max-w-[900px] animate-fade text-center kb:mt-0 kb:h-0 kb:overflow-hidden sm:mt-1.5">
          <h1
            className={`text-balance font-bold tracking-[-0.02em] text-ink ${
              display ? "text-[28px] leading-[1.3] sm:text-[40px]" : "text-[22px] leading-[1.3] sm:text-[28px]"
            }`}
          >
            {title}
          </h1>
          {subtitle && (
            // 부제 뒤에 양옆이 반원인 회색 반투명 띠를 깝니다. 생일(밝은 하늘) 같은 밝은 배경에서도 읽히게, 모든 화면에 똑같이 (차명근)
            <p className={`mt-2 whitespace-pre-line text-pretty text-ink-sub ${display ? "text-[15px] sm:mt-3.5 sm:text-[17px]" : "text-[15px]"}`}>
              <span className="inline-block rounded-full bg-pill px-4 py-1 backdrop-blur-sm">{subtitle}</span>
            </p>
          )}
        </header>

        <div className="flex-1" />

        <footer ref={footerEl} className="flex min-h-0 flex-col items-center gap-3">
          {/* 안내 문구는 받침대 위에 겹칠 때가 있어, 어두운 알약 바탕을 깔아 어디서든 읽히게 합니다 */}
          {/* 알림(notice)은 안내 알약 자리에 같은 모양으로 잠깐 떴다가 원래 안내로 돌아옵니다.
              안내가 없는 화면도 알림을 쓰면 자리를 미리 비워 둡니다. 알림이 뜰 때 스노우볼이 밀리거나 명판을 가리지 않습니다 */}
          <p role="status" className="sr-only">
            {notice}
          </p>
          {(mobileHint || notice !== undefined) && (
            <p
              key={notice ? "notice" : "hint"}
              aria-hidden={!!notice}
              className={`${HINT_PILL} ${pillFade} kb:hidden sm:hidden ${notice || mobileHint ? "" : "invisible"}`}
            >
              {notice || mobileHint || "\u00a0"}
            </p>
          )}
          {(hint || notice !== undefined) && (
            <p
              key={notice ? "notice-wide" : "hint-wide"}
              aria-hidden={!!notice}
              className={`${HINT_PILL} ${pillFade} hidden sm:block ${notice || hint ? "" : "invisible"}`}
            >
              {notice || hint || "\u00a0"}
            </p>
          )}
          {children}
          {below && <div className="contents kb:hidden">{below}</div>}
        </footer>
      </div>
      {/* 사진 찍기 화면 (이민정): 위쪽에 닫기 · 눈 버튼, 아래쪽에 안내와 저장 버튼만 둡니다 */}
      {photo && (
        <div className="pointer-events-none absolute inset-0 z-10 flex animate-fade flex-col items-center justify-end gap-3 px-4 pb-[max(env(safe-area-inset-bottom),20px)] pt-4 sm:px-8 sm:pb-8 sm:pt-8">
          <div className="pointer-events-auto absolute left-4 top-4 sm:left-8 sm:top-8">
            <IconButton icon="x" label="사진 찍기 닫기" onClick={closePhoto} />
          </div>
          <div className="pointer-events-auto absolute right-4 top-4 sm:right-8 sm:top-8">
            <IconButton icon={shakeButton.icon} label={shakeButton.label} onClick={shake} />
          </div>
          <p role="status" className="sr-only">
            {notice}
          </p>
          <div ref={photoFootEl} className="flex flex-col items-center gap-3">
            <p key={notice ? "notice" : "hint"} aria-hidden={!!notice} className={`${HINT_PILL} ${pillFade} sm:hidden`}>
              {notice || PHOTO_HINT_MOBILE}
            </p>
            <p key={notice ? "notice-wide" : "hint-wide"} aria-hidden={!!notice} className={`${HINT_PILL} ${pillFade} hidden sm:block`}>
              {notice || PHOTO_HINT}
            </p>
            <Button icon="download" className="pointer-events-auto" disabled={saving} onClick={saveImage}>
              이미지 저장
            </Button>
          </div>
        </div>
      )}
      {/* 찍히는 순간 잠깐 밝아지는 면 */}
      <div ref={flashEl} className="pointer-events-none absolute inset-0 z-20 bg-white opacity-0" aria-hidden="true" />
      {savedUrl && saveAs && <SavedImage url={savedUrl} name={saveAs} onClose={closeSaved} />}
    </main>
  );
}
