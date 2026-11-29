"use client";

// 스노우볼 보기 화면. DB 에 연결되어 있습니다.
//  - 친구: 스노우볼을 보고 오너먼트를 답니다. 메시지 내용은 볼 수 없습니다.
//  - 주인: 메시지를 읽고, 오너먼트를 지우고, 공유 링크를 복사합니다.
// 동작만 하는 최소 형태입니다. 모양은 DESIGN.md 에 맞춰 자유롭게 바꾸세요.
// 친구 화면(10~13)과 상태 화면은 시안 C 로 바꿨습니다: components/friend/FriendFlow, components/stage/GlobeStatus (김미영)
// 주인 화면(05~07)은 components/owner/OwnerHome 으로 옮겼습니다. 메시지 열기 · 지우기 · 나가기 호출은 그대로입니다 (김미영)
// 개발용: /globe/demo?preview=friend 이면 샘플 스노우볼을 친구 입장에서 봅니다(저장하지 않음).
// 개발용: /globe/demo?kind=newyear 이면 샘플을 새해 스노우볼로 봅니다(오너먼트는 복주머니 · 방패연 · 노리개를 번갈아, 저장하지 않음, 차명근).
// 개발용: /globe/demo?full=1 이면 샘플을 오너먼트 자리 수만큼 채워 "가득 찼어요" 화면을 봅니다(저장하지 않음, 김미영).
//         친구 입장(&preview=friend)에 &next=1 을 더하면 "두 번째 스노우볼이 있을 때"의 가득 찬 화면을 봅니다.

import { useSearchParams } from "next/navigation";
import { useRouteId } from "@/lib/route-id";
import { useEffect, useRef, useState } from "react";
import { getGlobe, getMessages, type Globe } from "@/lib/api";
import { clearOwnerToken, loadOwnerToken } from "@/lib/owner-token";
import { SAMPLE_GLOBE } from "@/lib/sample-data";
import { MAX_ORNAMENTS, shapesFor } from "@/lib/snowglobe";
import { defaultTheme, toKind, type GlobeKind } from "@/lib/theme";
import FriendFlow from "./friend/FriendFlow";
import OwnerHome from "./owner/OwnerHome";
import GlobeStatus from "./stage/GlobeStatus";


type MotionPermission = { requestPermission?: () => Promise<"granted" | "denied"> };

type View =
  | { status: "loading" }
  | { status: "missing" }
  | { status: "error"; message: string }
  | { status: "ready"; globe: Globe; isOwner: boolean; token: string | null };

const DEMO = "demo";

function decode(value: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

// 샘플 오너먼트를 돌려 써서 자리 수만큼 채웁니다 (가득 찬 화면 확인용)
function fillSample(globe: Globe): Globe {
  const base = globe.ornaments;
  const ornaments = Array.from({ length: MAX_ORNAMENTS }, (_, i) => ({ ...base[i % base.length], id: `full-${i}` }));
  return { ...globe, ornaments };
}

// 샘플을 새해 · 생일 스노우볼로 바꿉니다: 그 주제의 꾸미기 기본값에, 오너먼트 모양은 그 주제 전용 세 가지를 번갈아
function kindSample(globe: Globe, kind: GlobeKind): Globe {
  const shapes = shapesFor(kind);
  return { ...globe, theme: defaultTheme(kind), ornaments: globe.ornaments.map((item, i) => ({ ...item, shape: shapes[i % shapes.length] })) };
}

// urlKind: 주소의 테마(?kind=). 없으면 크리스마스를 먼저, 없으면 그 ID 의 첫 스노우볼 (예전 링크). 차명근
async function loadView(nickname: string, previewFriend = false, previewFull = false, previewKind: GlobeKind = "christmas", urlKind: GlobeKind | null = null, urlSlot: number | null = null): Promise<View> {
  if (nickname === DEMO) {
    const sample = previewKind === "christmas" ? SAMPLE_GLOBE : kindSample(SAMPLE_GLOBE, previewKind);
    const globe = previewFull ? fillSample(sample) : sample;
    return { status: "ready", globe, isOwner: !previewFriend, token: null };
  }

  const globe = await getGlobe(nickname, urlKind, urlSlot);
  if (!globe.ok) return { status: "error", message: globe.message };
  if (!globe.data) return { status: "missing" };

  const kind = globe.data.kind ?? toKind(globe.data.theme?.kind);
  const slot = globe.data.slot ?? 1;
  const token = loadOwnerToken(nickname, kind, slot);
  if (token) {
    const messages = await getMessages(nickname, token, kind, slot);
    if (messages.ok) {
      return { status: "ready", globe: { ...globe.data, ornaments: messages.data }, isOwner: true, token };
    }
    if (messages.code === "invalid_owner_token") clearOwnerToken(nickname, kind, slot);
  }
  return { status: "ready", globe: globe.data, isOwner: false, token: null };
}

export default function GlobeView() {
  const id = useRouteId();
  const nickname = decode(id).trim().toLowerCase();
  const isDemo = nickname === DEMO;
  const searchParams = useSearchParams();
  const previewFriend = isDemo && searchParams.get("preview") === "friend";
  const previewFull = isDemo && searchParams.get("full") === "1";
  const previewKind: GlobeKind = isDemo ? toKind(searchParams.get("kind")) : "christmas"; // 미리 보기: /globe/demo?kind=newyear · ?kind=birthday
  // 같은 ID 의 테마별 스노우볼: /globe/아이디?kind=birthday (차명근)
  const urlKind: GlobeKind | null = !isDemo && searchParams.get("kind") ? toKind(searchParams.get("kind")) : null;
  // 같은 테마의 몇 번째 스노우볼인지 (?n=2). 없으면 첫 번째
  const urlSlot: number | null = !isDemo && Number(searchParams.get("n")) > 1 ? Math.floor(Number(searchParams.get("n"))) : null;

  const [view, setView] = useState<View>({ status: "loading" });
  const [shakeSignal, setShakeSignal] = useState(0);
  const lastShake = useRef(0);

  useEffect(() => {
    let cancelled = false;
    loadView(nickname, previewFriend, previewFull, previewKind, urlKind, urlSlot).then((next) => {
      if (!cancelled) setView(next);
    });
    return () => {
      cancelled = true;
    };
  }, [nickname, previewFriend, previewFull, previewKind, urlKind, urlSlot]);

  const refresh = async () => setView(await loadView(nickname, previewFriend, previewFull, previewKind, urlKind, urlSlot));

  // 휴대폰을 흔들면 눈이 내립니다.
  useEffect(() => {
    const onMotion = (event: DeviceMotionEvent) => {
      const a = event.accelerationIncludingGravity;
      if (!a) return;
      const strength = Math.hypot(a.x ?? 0, a.y ?? 0, a.z ?? 0);
      const now = Date.now();
      if (strength > 22 && now - lastShake.current > 700) {
        lastShake.current = now;
        setShakeSignal((count) => count + 1);
      }
    };
    window.addEventListener("devicemotion", onMotion);
    return () => window.removeEventListener("devicemotion", onMotion);
  }, []);

  const shake = async () => {
    setShakeSignal((count) => count + 1);
    // iPhone 은 버튼을 누른 순간에만 흔들기 권한을 물어볼 수 있습니다. 거부해도 버튼은 계속 동작합니다.
    const motion = (globalThis as { DeviceMotionEvent?: MotionPermission }).DeviceMotionEvent;
    try {
      await motion?.requestPermission?.();
    } catch {
      // 권한을 받지 못해도 그대로 진행
    }
  };

  if (view.status === "loading") return <GlobeStatus kind="loading" globeKind={isDemo ? previewKind : (urlKind ?? undefined)} />;
  if (view.status === "missing") return <GlobeStatus kind="missing" />;
  if (view.status === "error") return <GlobeStatus kind="error" message={view.message} onRetry={refresh} />;

  const { globe, isOwner, token } = view;

  // 친구 화면 (10~13)
  // key: 가득 차서 같은 ID 의 다음 스노우볼로 넘어가면, 앞 스노우볼에서 단 장식 · 단계가 따라오지 않게 새로 시작합니다 (김미영)
  if (!isOwner) return <FriendFlow key={`${globe.kind ?? ""}-${globe.slot ?? 1}`} nickname={nickname} globe={globe} preview={previewFriend} onAdded={refresh} />;
  // 주인 화면 (05~07) · 이민정 님 3D 장면을 그대로 씁니다 (김미영)
  return (
    <OwnerHome
      nickname={nickname}
      globe={globe}
      token={token}
      isDemo={isDemo}
      shakeSignal={shakeSignal}
      onShake={shake}
      onRefresh={refresh}
    />
  );
}
