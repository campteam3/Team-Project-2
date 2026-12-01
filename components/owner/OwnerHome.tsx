"use client";

// 주인 화면 (와이어프레임 05~07)
//   05 내 스노우볼(열기 전): 도착한 오너먼트 수 + "스노우볼 열기"
//   06 열고 난 뒤: 오너먼트를 눌러 읽기, 읽은 수, 링크 공유
//   07 메시지 열람: 카드 + 이전 · 다음 · 닫기, 주인은 지울 수 있음. 고른 오너먼트는 빛나고 정면으로 돌아옵니다
//   빈 상태: 오너먼트가 0개면 링크 공유를 권합니다
// 다른 화면(오프닝 · 만들기 · 친구)과 같은 무대(Stage)를 써서, 겨울밤 배경이 화면 전체에 깔립니다.

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import Stage from "@/components/stage/Stage";
import { useNotice } from "@/components/stage/useNotice";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Dock } from "@/components/ui/Dock";
import { closeGlobe, deleteOrnament, type Globe } from "@/lib/api";
import { showLinkToCopy } from "@/lib/copy";
import { copyShareLink } from "@/lib/share-link";
import { clearOwnerToken, globePath } from "@/lib/owner-token";
import { globeShareUrl } from "@/lib/ait";
import { findRoom, ordinal, type Room } from "@/lib/next-globe";
import { giftResult } from "@/lib/gift-link";
import { loadReadState, saveReadState, type ReadState } from "@/lib/read-state";
import { MAX_ORNAMENTS } from "@/lib/snowglobe";
import { itemWord, parseTheme } from "@/lib/theme";
import { globeName } from "@/components/friend/FriendFlow";
import ShareDock from "./ShareDock";
import MessageViewer from "./MessageViewer";

// 주인 화면에서 나가는 글자 링크. "이 기기에서 나가기"는 딱딱하게 읽혀서 바꿨습니다 (FEEDBACK C2)
const LEAVE_LABEL = "내 스노우볼에서 나가기";

type Props = {
  nickname: string;
  globe: Globe; // 주인으로 열었으므로 메시지 내용이 들어 있습니다
  token: string | null;
  isDemo: boolean;
  onRefresh: () => Promise<void>;
  // 아래 두 값은 예전 화면용으로 GlobeView 가 넘겨 줍니다. 지금은 무대(Stage)가 흔들기를 직접 처리합니다.
  shakeSignal?: number;
  onShake?: () => void;
};

export default function OwnerHome({ nickname, globe, token, isDemo, onRefresh }: Props) {
  const [state, setState] = useState<ReadState>(() => loadReadState(nickname));
  const kind = parseTheme(globe.theme).kind;
  const item = itemWord(kind); // 크리스마스는 "오너먼트", 생일 · 새해는 "장식"
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [notice, say] = useNotice(); // "링크를 복사했어요" 같은 알림. 안내 알약 자리에 뜹니다

  // 받은 기념 메시지를 달고 들어왔으면(?gift=added · already) 한 번 알리고 주소에서 지웁니다 (FEEDBACK F1, 차명근)
  const arrived = giftResult(useSearchParams());
  useEffect(() => {
    if (!arrived) return;
    say(arrived === "already" ? "이미 달려 있어요" : `받은 ${item.obj} 달았어요`);
    window.history.replaceState(null, "", globePath(nickname, kind, globe.slot));
    // 알림 글자의 낱말(item)은 주제가 바뀔 때만 달라지고, 이 알림은 들어올 때 한 번만 띄웁니다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [arrived, nickname, say]);
  const [openShake, setOpenShake] = useState(0);

  const ornaments = globe.ornaments;
  const total = ornaments.length;
  const opened = state.opened || total === 0;
  const readCount = ornaments.filter((o) => state.read.includes(o.id)).length;
  const index = selectedId ? ornaments.findIndex((o) => o.id === selectedId) : -1;
  const selected = index >= 0 ? ornaments[index] : null;
  const name = globeName(globe);
  const url = globeShareUrl(nickname, kind, globe.slot);

  const update = (next: ReadState) => {
    setState(next);
    saveReadState(nickname, next);
  };

  // 05 → 06: 한 번 열면 이 브라우저에서는 계속 열린 상태입니다. 열 때 눈이 날립니다.
  const open = () => {
    update({ ...state, opened: true });
    setOpenShake((n) => n + 1);
  };

  const select = (id: string) => {
    if (!opened) return say("먼저 스노우볼을 열어 주세요");
    setSelectedId(id);
    if (!state.read.includes(id)) update({ opened: true, read: [...state.read, id] });
  };

  // 아직 안 읽은 첫 메시지부터 엽니다 (모두 읽었으면 첫 메시지)
  const readNext = () => {
    const next = ornaments.find((o) => !state.read.includes(o.id)) ?? ornaments[0];
    if (next) select(next.id);
  };

  const move = (delta: number) => {
    if (!total) return;
    select(ornaments[(index + delta + total) % total].id);
  };

  const remove = async () => {
    if (!selected || !token) return;
    if (!window.confirm(`${selected.sender_name} 님의 ${item.obj} 지울까요? 지우면 되돌릴 수 없어요.`)) return;
    setDeleting(true);
    const result = await deleteOrnament(nickname, token, selected.id);
    setDeleting(false);
    say(result.ok ? `${item.obj} 지웠어요` : result.message);
    if (result.ok) {
      setSelectedId(null);
      await onRefresh();
    }
  };

  const leave = async () => {
    if (token) await closeGlobe(token);
    clearOwnerToken(nickname, kind, globe.slot);
    await onRefresh(); // 이제 친구 화면으로 보입니다
  };

  const copyLink = async () => {
    if (await copyShareLink(url)) say("링크를 복사했어요");
    else showLinkToCopy(url);
  };

  // 가득 참: 막힌 것이 아니라 완성으로 알리고, 받은 마음을 지우는 대신 같은 테마의 다음 스노우볼로 이어 갑니다 (팀 결정 2026-11-29)
  const full = total >= MAX_ORNAMENTS;
  const slot = globe.slot ?? 1;
  // 자리가 남은 내 다른 스노우볼이 있으면 그쪽을 보여 주고, 없으면 하나 더 만들기를 권합니다. 샘플(demo)은 DB 를 읽지 않습니다
  const [found, setFound] = useState<Room | null>(null);
  useEffect(() => {
    if (!full || isDemo) return;
    let alive = true;
    findRoom(nickname, kind, slot).then((next) => {
      if (alive) setFound(next);
    });
    return () => {
      alive = false;
    };
  }, [full, isDemo, nickname, kind, slot]);
  const room: Room | null = isDemo ? { next: null, total: 1 } : found;
  const nextName = room ? `${ordinal(room.next ?? room.total + 1)} 스노우볼` : "";
  // 가득 찬 화면은 제목부터 "완성"을 알립니다: 축하 제목 + 종이 조각. 스노우볼 이름은 받침대 명판에 그대로 있습니다
  // 휴대폰(360px)에서 한 줄에 들어가도록 제목은 짧게, 나머지는 부제로 내렸습니다
  const subtitle =
    full && opened
      ? `${total}개의 마음이 모였어요 · ${readCount}개 읽었어요`
      : total === 0
      ? `아직 ${item.subj} 없어요`
      : !opened
        ? `${item.noun} ${total}개가 도착했어요`
        : readCount === total
          ? `${item.noun} ${total}개를 모두 읽었어요`
          : `${total}개 중 ${readCount}개 읽었어요`;

  const hint =
    total === 0
      ? "링크를 보내 친구를 불러 보세요"
      : !opened
        ? `열면 ${item.obj} 눌러 메시지를 읽을 수 있어요`
        : selected
          ? undefined
          : full && room
            ? room.next
              ? `이제 친구들은 ${nextName}로 안내돼요`
              : "하나 더 만들어 마음을 이어서 받아 보세요"
            : `${item.obj} 눌러 메시지를 읽어 보세요`;

  return (
    <Stage
      theme={parseTheme(globe.theme)}
      ornaments={ornaments}
      // 열기 전에는 평소와 같은 화면(이름 · "N개가 도착했어요")이고, 열었을 때 축하 화면으로 바뀝니다. 같은 제목이 두 번 나오지 않게 (김미영)
      title={full && opened ? "마음으로 가득 찼어요 🎉" : name}
      // 가득 찬 스노우볼을 열었을 때(이미 열려 있으면 들어올 때) 종이 조각이 한 번 흩날립니다
      celebrate={full && opened ? openShake + 1 : 0}
      subtitle={subtitle}
      hint={hint}
      hintMobile={hint}
      notice={notice}
      saveAs={name}
      onNotice={say}
      plateText={name}
      highlightId={selected?.id}
      focusId={selected?.id}
      // 읽는 메시지의 오너먼트 쪽으로 확대합니다. 고정은 아니어서 다시 줄일 수 있습니다 (이민정)
      // 메시지 카드 높이는 메시지 길이와 상관없이 같게 두어(MessageViewer), 확대된 오너먼트가 늘 화면 위쪽 같은 자리에 오고 카드에 가리지 않습니다 (2026-12-01)
      focusZoom
      // 확대의 기준 크기는 카드가 뜨기 전 스노우볼 크기로 둡니다. 카드에 맞춰 다시 재면 빈 곳이 좁은 휴대폰에서 기준이 아주 작아져 확대해도 작았습니다.
      // 오너먼트는 카드 위 지금 보이는 빈 곳의 가운데에 놓입니다 (Stage 의 getSafeArea · focusTop)
      holdGlobe={!!selected}
      onSelectOrnament={select}
      extraShake={openShake}
      below={
        !isDemo && token && !selected ? (
          <button
            type="button"
            onClick={leave}
            className="pointer-events-auto -my-1.5 inline-flex min-h-11 items-center px-3 text-[13px] text-ink-sub underline underline-offset-4 hover:text-ink"
          >
            {LEAVE_LABEL}
          </button>
        ) : undefined
      }
    >
      {selected ? (
        <div key="viewer" className="flex w-full flex-col items-center gap-4">
          <MessageViewer
            ornament={selected}
            index={index}
            total={total}
            canDelete={!isDemo && !!token}
            deleting={deleting}
            onDelete={remove}
            itemName={item.noun}
          />
          <Dock label="메시지 넘기기">
            <Button variant="secondary" icon="arrow-left" onClick={() => move(-1)} disabled={total < 2}>
              이전
            </Button>
            <Button variant="secondary" onClick={() => setSelectedId(null)}>
              닫기
            </Button>
            <Button onClick={() => move(1)} disabled={total < 2}>
              다음
            </Button>
          </Dock>
        </div>
      ) : !opened ? (
        <div key="closed" className="flex w-full animate-rise justify-center">
          <Dock label="스노우볼 열기">
            <Button onClick={open}>스노우볼 열기</Button>
            <Button variant="secondary" icon="copy" onClick={copyLink}>
              링크 복사
            </Button>
          </Dock>
        </div>
      ) : (
        <div key="share" className="flex w-full animate-rise flex-col items-center gap-3">
          {/* 휴대폰에서는 작은 오너먼트를 정확히 누르기 어려워, 버튼으로도 메시지를 열 수 있게 합니다 */}
          {total > 0 && (
            <Button variant="secondary" icon="message" onClick={readNext} className="pointer-events-auto">
              {readCount < total ? "안 읽은 메시지 읽기" : "메시지 다시 읽기"}
            </Button>
          )}
          {full ? (
            // 가득 찬 스노우볼의 링크는 더 보내도 달 수 없으므로, 링크 공유 대신 다음 스노우볼로 이어 줍니다
            room && (
              <Dock label="다음 스노우볼">
                {room.next ? (
                  <ButtonLink href={globePath(nickname, kind, room.next)}>{nextName} 보기</ButtonLink>
                ) : (
                  // 같은 ID · 같은 테마로 하나 더 (like: 지금 꾸민 모양 · 명판 이름을 그대로 가져갑니다)
                  <ButtonLink href={isDemo ? `/new?kind=${kind}` : `/new?kind=${kind}&id=${encodeURIComponent(nickname)}&like=${slot}`}>{nextName} 만들기</ButtonLink>
                )}
              </Dock>
            )
          ) : (
            <ShareDock url={url} title={name} onNotice={say} kind={kind} />
          )}
        </div>
      )}
    </Stage>
  );
}
