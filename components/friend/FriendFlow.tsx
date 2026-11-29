"use client";

// 친구 흐름 (와이어프레임 10~13): 친구 스노우볼 → 오너먼트 고르기 → 메시지 쓰기 → 달리는 장면 · 완료
// 한 화면 안에서 단계만 바뀌므로 3D 는 한 번만 불러옵니다.
// DB 호출은 기존 OrnamentForm 과 같은 addOrnament 를 그대로 씁니다. 메시지 내용은 주인만 읽습니다.
//
// 개발용 미리보기: /globe/demo?preview=friend 이면 샘플 스노우볼에 저장 없이 달아 봅니다. (&full=1 이면 가득 찬 상태)
// 가득 참: 오너먼트가 MAX_ORNAMENTS(트리 자리 수 = DB 한도 39)개면 빈손으로 돌려보내지 않습니다 (팀 결정 2026-11-29, 김미영)
//   - 주인에게 자리가 남은 같은 테마 스노우볼이 있으면 그쪽에 달도록 안내합니다 (미리 보기는 &next=1)
//   - 없으면 주인에게 "하나 더 만들어 달라"고 카카오톡으로 알립니다. "나도 만들기"는 두 번째 버튼입니다.

import dynamic from "next/dynamic";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import Stage from "@/components/stage/Stage";
import { useNotice } from "@/components/stage/useNotice";
import { shareToKakao } from "@/components/owner/ShareDock";
import { globePath, globeShareUrl, IS_AIT } from "@/lib/ait";
import { showLinkToCopy } from "@/lib/copy";
import { loadKakao } from "@/lib/kakao";
import { findRoom, type Room } from "@/lib/next-globe";
import { copyShareLink, openShareSheet } from "@/lib/share-link";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Dock } from "@/components/ui/Dock";
import { addOrnament, type Globe, type Ornament } from "@/lib/api";
import { MAX_ORNAMENTS, shapesFor, type OrnamentShape } from "@/lib/snowglobe";
import { itemWord, ORNAMENT_OPTIONS, parseTheme } from "@/lib/theme";
import { FLY_TOTAL } from "@/components/snowglobe/ornamentFlight";
import MessageCard from "./MessageCard";
import OrnamentPickDock from "./OrnamentPickDock";

type Step = "view" | "pick" | "write" | "done";

// 오너먼트 하나만 크게 보여 주는 장면. 고르기 단계에 들어갈 때에만 받습니다 (첫 화면을 무겁게 하지 않게)
const GiftOrnamentScene = dynamic(() => import("@/components/gift/GiftOrnamentScene"), { ssr: false, loading: () => null });

const PENDING = "pending"; // 고르는 중인 내 오너먼트(아직 저장 전)
const HINT = "드래그로 돌리고, 스크롤로 크게 볼 수 있어요";
const HINT_MOBILE = "폰을 흔들어 눈을 내려 보세요";

// 스노우볼 이름: 이름을 따로 정하지 않았으면(= 닉네임) "○○의 스노우볼"로 보여 줍니다
export function globeName(globe: Pick<Globe, "title" | "nickname">) {
  return globe.title.trim().toLowerCase() === globe.nickname ? `${globe.title}의 스노우볼` : globe.title;
}

export function PinLabel({ text }: { text: string }) {
  return (
    <span className="relative block animate-rise whitespace-nowrap rounded-full border border-glass-border bg-night-900/90 px-3 py-1.5 text-xs font-bold text-glow shadow-[0_6px_18px_rgba(0,0,0,0.45)]">
      {text}
      <span className="absolute left-1/2 top-full -mt-px size-0 -translate-x-1/2 border-x-[6px] border-t-[6px] border-x-transparent border-t-night-900/90" aria-hidden="true" />
    </span>
  );
}

type Props = {
  nickname: string;
  globe: Globe;
  preview?: boolean;
  onAdded: () => Promise<void>;
};

export default function FriendFlow({ nickname, globe, preview = false, onAdded }: Props) {
  const [step, setStep] = useState<Step>("view");
  const [colorId, setColorId] = useState(ORNAMENT_OPTIONS[0].id);
  const [shape, setShape] = useState<OrnamentShape>(() => shapesFor(parseTheme(globe.theme).kind)[0]); // 새해 스노우볼은 복주머니부터
  const [sender, setSender] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [mine, setMine] = useState<Ornament | null>(null); // 방금 단 내 오너먼트
  const [earlier, setEarlier] = useState<Ornament[]>([]); // 이번에 들어와서 그 전에 단 내 오너먼트들 (FEEDBACK A6)
  const [landed, setLanded] = useState(false); // 달리는 움직임이 끝났는지

  // 달리는 움직임(손에서 트리로 날아가 앉기)이 끝난 뒤 "내 오너먼트" 말풍선을 보여 줍니다
  useEffect(() => {
    if (step !== "done") return;
    const id = setTimeout(() => setLanded(true), FLY_TOTAL * 1000 + 100);
    return () => clearTimeout(id);
  }, [step]);

  const theme = parseTheme(globe.theme);
  const item = itemWord(theme.kind); // 크리스마스는 "오너먼트", 생일 · 새해는 "장식"
  const name = globeName(globe);
  const color = ORNAMENT_OPTIONS.find((o) => o.id === colorId)!.color;
  // 3D 에 그릴 오너먼트: 기존 + (달았으면) 내 오너먼트들 + (고르는 중이면) 미리 보기
  const ornaments = [...globe.ornaments];
  for (const own of mine ? [...earlier, mine] : earlier) {
    if (!ornaments.some((o) => o.id === own.id)) ornaments.push(own);
  }
  const count = ornaments.length;
  const earlierIds = earlier.map((o) => o.id);
  if (step === "pick" || step === "write") ornaments.push({ id: PENDING, color, sender_name: "", shape, position: null, created_at: "" });

  const full = count >= MAX_ORNAMENTS; // 자리가 모두 찼음
  const slot = globe.slot ?? 1;
  const [notice, say] = useNotice();
  const search = useSearchParams();
  const previewNext = search.get("next") === "1";
  // 이어 만든 스노우볼(2번부터)에서는 앞 스노우볼을 구경하러 갈 수 있게 작은 링크를 둡니다. 앞에서 이미 단 친구가 "내 장식이 어디 갔지?" 하지 않게 (미리 보기는 &prev=1)
  const prevHref = preview
    ? search.get("prev") === "1"
      ? "/globe/demo?preview=friend&full=1&next=1"
      : ""
    : slot > 1
      ? globePath(nickname, theme.kind, slot - 1)
      : "";
  // 가득 찼으면 주인의 같은 테마 스노우볼 가운데 자리가 남은 곳을 찾습니다. 미리 보기는 DB 를 읽지 않습니다
  const [found, setFound] = useState<Room | null>(null);
  useEffect(() => {
    if (!full || preview) return;
    let alive = true;
    findRoom(nickname, theme.kind, slot).then((next) => {
      if (alive) setFound(next);
    });
    return () => {
      alive = false;
    };
  }, [full, preview, nickname, theme.kind, slot]);
  const room: Room | null = preview ? { next: previewNext ? 2 : null, total: previewNext ? 2 : 1 } : found;
  const mustNotify = full && !!room && !room.next; // 이어 갈 스노우볼이 없음 → 주인에게 알리기

  // 카카오 SDK 는 버튼을 누르기 전에 불러 둡니다 (누른 뒤에 불러오면 브라우저가 공유 창을 막을 수 있음)
  useEffect(() => {
    if (mustNotify && !IS_AIT) void loadKakao();
  }, [mustNotify]);

  // 주인에게 "가득 찼으니 하나 더 만들어 달라"고 알립니다. 카카오톡 → 휴대폰 공유 창 → 링크 복사 순서로 넘어갑니다
  const notifyOwner = async () => {
    const url = globeShareUrl(nickname, theme.kind, slot);
    const text = `${name} · 마음으로 가득 찼어요! 더 달 수 있게 스노우볼을 하나 더 만들어 줘`;
    const share = { description: "마음을 더 달 수 있게 스노우볼을 하나 더 만들어 주세요.", button: "내 스노우볼 열기", text };
    if (IS_AIT ? await openShareSheet(url, text) : await shareToKakao(url, `${name} · 마음으로 가득 찼어요`, share, theme.kind)) return;
    if (await copyShareLink(url)) say("링크를 복사했어요. 주인에게 보내 주세요");
    else showLinkToCopy(url);
  };

  const submit = async () => {
    if (busy) return;
    if (!sender.trim()) return setError("보내는 사람 이름을 적어 주세요.");
    if (!message.trim()) return setError("메시지를 적어 주세요.");
    setError("");

    if (preview) {
      setMine({ id: `preview-${Date.now()}`, color, sender_name: sender, shape, position: null, created_at: "" });
    } else {
      setBusy(true);
      const result = await addOrnament(nickname, sender, message, color, shape, globe.kind ?? theme.kind, globe.slot); // 모양도 함께 저장 (#12 · PR #13). 같은 ID 의 그 테마 스노우볼에 (차명근)
      setBusy(false);
      if (!result.ok) {
        // 쓰는 사이에 다른 친구가 마지막 자리를 채웠으면, 오류 문구 대신 가득 찬 화면으로 돌아갑니다 (쓴 글은 지우지 않음)
        if (result.code === "globe_full") {
          setStep("view");
          await onAdded();
          return;
        }
        return setError(result.message);
      }
      setMine(result.data);
      void onAdded(); // 목록을 다시 불러옵니다 (메시지 내용은 오지 않음)
    }
    if (mine) setEarlier((list) => [...list, mine]); // 먼저 단 것도 "내 오너먼트"로 기억합니다
    setMessage("");
    setLanded(false);
    setStep("done");
  };

  const common = { theme, ornaments, plateText: name, hint: HINT, hintMobile: theme.kind === "newyear" || theme.kind === "birthday" ? "폰을 흔들어 폭죽을 터뜨려 보세요" : HINT_MOBILE };

  if (step === "view") {
    const fullHint = !room
      ? "마음으로 가득 찼어요"
      : room.next
        ? "새 스노우볼에 마음을 이어 달 수 있어요" // 친구에게는 몇 번째인지보다 "이어 달 곳이 있다"가 중요해서 번호를 말하지 않습니다
        : "새 스노우볼을 만들어 달라고 주인에게 알려 주세요";
    return (
      <Stage
        {...common}
        title={name}
        subtitle={
          full
            ? `마음 ${count}개로 가득 찼어요`
            : count > 0
              ? `${item.noun} ${count}개가 달려 있어요`
              : `아직 ${item.subj} 없어요. 첫 번째로 마음을 달아 주세요`
        }
        hint={full ? fullHint : HINT}
        hintMobile={full ? fullHint : common.hintMobile}
        notice={notice}
        highlightId={mine?.id}
        // 내가 단 오너먼트는 모두 "내 오너먼트" 말풍선으로 알려 줍니다 (FEEDBACK A6)
        pinId={mine?.id}
        morePinIds={earlierIds}
        pin={mine ? <PinLabel text={`내 ${item.noun}`} /> : undefined}
        below={
          <div className="flex flex-wrap items-center justify-center">
            <Link
              href={`/login?nickname=${encodeURIComponent(nickname)}${theme.kind !== "christmas" ? `&kind=${theme.kind}` : ""}${globe.slot && globe.slot > 1 ? `&n=${globe.slot}` : ""}`}
              className="pointer-events-auto -my-1.5 inline-flex min-h-11 items-center px-3 text-[13px] text-ink-sub underline underline-offset-4 hover:text-ink"
            >
              이 스노우볼의 주인이에요
            </Link>
            {prevHref && (
              <Link href={prevHref} className="pointer-events-auto -my-1.5 inline-flex min-h-11 items-center px-3 text-[13px] text-ink-sub underline underline-offset-4 hover:text-ink">
                이전 스노우볼 보기
              </Link>
            )}
          </div>
        }
      >
        <div key={step} className="flex w-full animate-rise justify-center">
          {full ? (
            // 이어 갈 곳을 찾는 동안에는 버튼을 비워 둡니다 (찾은 뒤 버튼이 바뀌어 잘못 누르지 않게)
            room && (
              <Dock label="다음 할 일" className="max-[400px]:w-full max-[400px]:flex-col max-[400px]:items-stretch max-[400px]:rounded-[28px]">
                {room.next ? (
                  <ButtonLink href={preview ? "/globe/demo?preview=friend&prev=1" : globePath(nickname, theme.kind, room.next)}>새 스노우볼에 달기</ButtonLink>
                ) : (
                  <Button icon="message" onClick={notifyOwner}>
                    주인에게 알리기
                  </Button>
                )}
                {/* 장식을 단 뒤의 [나도 만들기]와 같은 곳(첫 화면)으로 갑니다. 바로 만들기로 보내면 이미 스노우볼이 있는 친구도 새로 만들게 됩니다 (첫 화면에는 "이미 스노우볼이 있어요"가 있음) */}
                <ButtonLink variant="secondary" href="/">
                  나도 만들기
                </ButtonLink>
              </Dock>
            )
          ) : (
            <Dock label="마음 달기">
              <Button onClick={() => setStep("pick")}>{mine ? "하나 더 달기" : "마음 달기"}</Button>
            </Dock>
          )}
        </div>
      </Stage>
    );
  }

  if (step === "pick") {
    return (
      <Stage
        {...common}
        onBack={() => setStep("view")}
        title={`${item.obj} 골라 주세요`}
        subtitle="1 / 2 단계"
        // 고르는 동안에는 스노우볼 대신 고른 오너먼트 하나를 크게 보여 줍니다. 스노우볼에 달린 모습은 작아서 모양 · 색을 견주기 어렵다는 의견 (차명근)
        // 달릴 자리는 다음 단계(메시지 쓰기)에서 스노우볼로 돌아와 보여 줍니다.
        scene={<GiftOrnamentScene shape={shape} color={color} scene={theme.kind === "newyear" ? "sunrise" : theme.kind === "birthday" ? "birthday" : "village"} />}
        hint="고르는 대로 바로 바뀌어요. 드래그로 돌리고, 스크롤로 크게 볼 수 있어요"
        hintMobile="고르는 대로 바로 바뀌어요"
      >
        <div key={step} className="flex w-full animate-rise justify-center">
          <OrnamentPickDock
            kind={theme.kind}
            shape={shape}
            onShape={setShape}
            colorId={colorId}
            onPick={setColorId}
            onBack={() => setStep("view")}
            onNext={() => setStep("write")}
          />
        </div>
      </Stage>
    );
  }

  if (step === "write") {
    return (
      <Stage
        {...common}
        onBack={() => setStep("pick")}
        title="마음을 적어 주세요"
        // 스노우볼 크기는 직전 그대로 둡니다 (카드에 맞춰 줄어들지 않게. FEEDBACK B5, 이슈 #67)
        holdGlobe
        // 쓰는 동안에는 고른 오너먼트를 화면 가운데에 크게 띄워 둡니다. [오너먼트 달기]를 누르면 그대로 트리로 날아가 달립니다 (이민정)
        heldId={PENDING}
        subtitle="2 / 2 단계 · 메시지는 스노우볼 주인만 읽을 수 있어요"
        hint={undefined}
        hintMobile={undefined}
        highlightId={PENDING}
        focusId={PENDING}
      >
        <div key={step} className="flex min-h-0 w-full animate-rise justify-center">
          <MessageCard
            sender={sender}
            onSender={setSender}
            message={message}
            onMessage={setMessage}
            error={error}
            busy={busy}
            onBack={() => setStep("pick")}
            onSubmit={submit}
            submitLabel={`${item.noun} 달기`}
          />
        </div>
      </Stage>
    );
  }

  // 13 달리는 장면 · 완료
  return (
    <Stage
      {...common}
      onBack={() => setStep("view")}
      title={`${item.obj} 달았어요`}
      subtitle={`${name} 주인이 열어 보면 메시지를 읽을 수 있어요`}
      hint={undefined}
      hintMobile={undefined}
      highlightId={mine?.id}
      arrivingId={mine?.id}
      // 자리에 앉을 때까지만 방금 단 오너먼트를 정면에 둡니다. 그 뒤에는 돌려서 먼저 단 내 오너먼트도 찾아볼 수 있습니다 (FEEDBACK A6)
      focusId={landed ? undefined : mine?.id}
      pinId={landed ? mine?.id : undefined}
      morePinIds={earlierIds}
      pin={landed ? <PinLabel text={`내 ${item.noun}`} /> : undefined}
    >
      <div key={step} className="flex w-full animate-rise justify-center">
        <Dock label="다음 할 일">
          <ButtonLink href="/">나도 만들기</ButtonLink>
          <Button variant="secondary" onClick={() => setStep("view")}>
            더 구경하기
          </Button>
        </Dock>
      </div>
    </Stage>
  );
}
