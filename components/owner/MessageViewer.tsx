"use client";

// 07 메시지 열람 카드 (DESIGN.md 8장 팝오버 카드 · 메시지 카드)
// 보낸 사람 · 단 날짜 · 메시지, 그리고 지우기. 이전 · 다음 · 닫기는 아래 도크에 있습니다.

import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import type { Ornament } from "@/lib/api";
import { kindOfShape } from "@/lib/snowglobe";
import { ornamentSwatch } from "@/lib/theme";

// 메시지 칸 (2026-12-01, 아이폰 제보 · 차명근)
// - 높이를 메시지 길이와 상관없이 늘 같게 둡니다: 화면 높이에서 제목 · 확대된 오너먼트 자리 · 아래 도크를 뺀 만큼(최소 84px, 최대 340px).
//   그래야 카드 높이가 메시지마다 달라지지 않아, 확대된 오너먼트가 늘 화면 위쪽 같은 자리에 오고 카드에 가리지 않습니다.
// - 글이 길면 칸 안에서 스크롤합니다. 기본 스크롤 막대는 숨기고, 오른쪽에 투명한 길 + 아이보리색의 작고 얇은 손잡이를 둡니다(끌어서도 움직임).
const TEXT_HEIGHT = "h-[clamp(84px,calc(74dvh-310px),340px)]";

function ScrollText({ text }: { text: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [thumb, setThumb] = useState<{ top: number; size: number } | null>(null); // 손잡이 위치 · 길이 (%), 넘치지 않으면 null

  const measure = useCallback(() => {
    const el = box.current;
    if (!el) return;
    const { scrollTop, scrollHeight, clientHeight } = el;
    if (scrollHeight <= clientHeight + 1) return setThumb(null);
    const size = Math.max(16, (clientHeight / scrollHeight) * 100);
    setThumb({ size, top: (scrollTop / (scrollHeight - clientHeight)) * (100 - size) });
  }, []);

  useEffect(() => {
    measure();
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [measure, text]);

  // 손잡이를 끌어 스크롤
  const drag = (event: ReactPointerEvent<HTMLDivElement>) => {
    const el = box.current;
    const track = event.currentTarget.parentElement;
    if (!el || !track) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const startY = event.clientY;
    const startTop = el.scrollTop;
    const ratio = (el.scrollHeight - el.clientHeight) / Math.max(1, track.clientHeight * (1 - (thumb?.size ?? 100) / 100));
    const move = (e: PointerEvent) => (el.scrollTop = startTop + (e.clientY - startY) * ratio);
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  return (
    <div className={`relative ${TEXT_HEIGHT}`}>
      <div
        ref={box}
        onScroll={measure}
        tabIndex={0}
        className="h-full overflow-y-auto overscroll-contain whitespace-pre-wrap break-words pr-4 text-base leading-[1.7] text-ink outline-none [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {text}
      </div>
      {thumb && (
        // 투명한 길 위의 아이보리색 얇은 손잡이 (생일 주제는 흰 카드라 남색, globals.css .scroll-thumb)
        <div className="absolute inset-y-1 right-0 w-3" aria-hidden="true">
          <div
            onPointerDown={drag}
            className="absolute right-1 w-[3px] cursor-grab touch-none rounded-full scroll-thumb"
            style={{ top: `${thumb.top}%`, height: `${thumb.size}%` }}
          />
        </div>
      )}
    </div>
  );
}

type Props = {
  ornament: Ornament;
  index: number;
  total: number;
  canDelete: boolean;
  deleting: boolean;
  onDelete: () => void;
  itemName?: string; // 지우기 버튼에 적을 이름: 크리스마스는 "오너먼트", 생일 · 새해는 "장식" (lib/theme.ts 의 itemWord)
};

function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getMonth() + 1}월 ${date.getDate()}일`;
}

export default function MessageViewer({ ornament, index, total, canDelete, deleting, onDelete, itemName = "오너먼트" }: Props) {
  const date = formatDate(ornament.created_at);

  return (
    <article
      aria-live="polite"
      // 읽는 동안 스노우볼이 오너먼트 쪽으로 확대되어 카드 뒤에 흰 눈 · 빨간 받침대가 놓이므로, 바탕을 짙게 깔아 글자가 읽히게 합니다 (이민정)
      className="glass glass-shadow pointer-events-auto flex w-full max-w-[480px] animate-rise flex-col gap-3 rounded-3xl bg-night-900/70 p-5 sm:p-6"
    >
      <header className="flex items-center gap-3">
        <span className="size-4 shrink-0 rounded-full border border-glass-border" style={{ background: ornamentSwatch(ornament.color, false, kindOfShape(ornament.shape)) }} aria-hidden="true" />
        <p className="min-w-0 flex-1 truncate text-base font-bold text-ink">{ornament.sender_name}</p>
        <p className="shrink-0 text-[13px] tabular-nums text-ink-sub">
          {date && <span>{date} · </span>}
          {index + 1} / {total}
        </p>
      </header>

      <ScrollText key={ornament.id} text={ornament.message?.trim() || "메시지를 불러오지 못했어요."} />

      {canDelete && (
        <button
          type="button"
          onClick={onDelete}
          disabled={deleting}
          className="-mb-2 inline-flex min-h-11 items-center self-end px-1 text-[13px] text-danger underline underline-offset-4 disabled:opacity-40"
        >
          {deleting ? "지우고 있어요" : `이 ${itemName} 지우기`}
        </button>
      )}
    </article>
  );
}
