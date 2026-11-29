"use client";

// 스노우볼 고르기 (크리스마스 · 생일 · 새해). 화면 왼쪽 위의 버튼을 누르면 그 아래로 목록이 펼쳐집니다. (차명근)
// 설계: docs/superpowers/specs/2026-11-27-newyear-globe-design.md 3-3
//  - 버튼에 지금 주제의 그림과 이름을 함께 보여 줍니다 ("크리스마스 ∨"). 글자 없는 화살표만으로는 다른 주제가 있는지 알기 어렵다는 피드백 (김미영, 2026-11-29)
//  - 처음 들어오면 "생일 · 새해도 있어요" 안내가 몇 초 떴다가 사라집니다. 목록을 한 번 열어 본 사람에게는 다시 띄우지 않습니다.
//  - 목록도 그림 + 이름입니다. 지금 고른 것은 테두리로 표시합니다. 바깥을 누르거나 Esc 를 누르면 닫힙니다.
//  - 고를 수 있는 주제는 lib/theme.ts 의 AVAILABLE_KINDS 입니다.

import { useEffect, useRef, useState } from "react";
import { Icon, type IconName } from "@/components/ui/Icons";
import { AVAILABLE_KINDS, KIND_LABEL, type GlobeKind } from "@/lib/theme";

const KIND_ICON: Record<GlobeKind, IconName> = { christmas: "tree", birthday: "cake", newyear: "sunrise" };

// 안내 말풍선: 화면이 뜨고 조금 뒤에 나타나, 읽고 알아챌 만큼 머문 뒤 사라집니다
const COACH_DELAY = 900;
const COACH_STAY = 5000;
const COACH_SEEN = "snowglobe:kind-picker-opened"; // 목록을 열어 본 적이 있는지 (이 브라우저에 기억)

function wasOpened() {
  try {
    return window.localStorage.getItem(COACH_SEEN) === "1";
  } catch {
    return false; // 저장소를 못 쓰는 브라우저에서는 매번 안내합니다
  }
}

export default function GlobeKindPicker({ kind, onPick }: { kind: GlobeKind; onPick: (kind: GlobeKind) => void }) {
  const [open, setOpen] = useState(false);
  const [coach, setCoach] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  // 다른 주제 이름을 안내에 그대로 적습니다 ("생일 · 새해도 있어요")
  const others = AVAILABLE_KINDS.filter((item) => item !== kind).map((item) => KIND_LABEL[item]).join(" · ");

  useEffect(() => {
    if (wasOpened()) return;
    const list = timers.current;
    list.push(setTimeout(() => setCoach(true), COACH_DELAY), setTimeout(() => setCoach(false), COACH_DELAY + COACH_STAY));
    return () => {
      list.forEach(clearTimeout);
      list.length = 0;
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onDown = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const toggle = () => {
    setOpen((value) => !value);
    // 한 번 열어 봤으면 안내는 그만 띄웁니다
    timers.current.forEach(clearTimeout);
    timers.current.length = 0;
    setCoach(false);
    try {
      window.localStorage.setItem(COACH_SEEN, "1");
    } catch {
      // 저장하지 못해도 그대로 진행
    }
  };

  return (
    <div ref={root} className="relative flex flex-col items-start gap-2">
      <button
        type="button"
        aria-label={`스노우볼 고르기 (지금: ${KIND_LABEL[kind]})`}
        title="스노우볼 고르기"
        aria-expanded={open}
        onClick={toggle}
        className="glass inline-flex h-11 items-center gap-1.5 rounded-full pl-3 pr-2.5 text-[14px] font-bold text-ink transition duration-200 ease-soft hover:bg-glass-strong active:scale-[0.97]"
      >
        <Icon name={KIND_ICON[kind]} size={20} />
        {KIND_LABEL[kind]}
        <Icon name="chevron-down" size={18} className={`transition-transform duration-200 ease-soft ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div role="group" aria-label="스노우볼 종류" className="glass flex animate-rise flex-col gap-1 rounded-3xl p-1">
          {AVAILABLE_KINDS.map((item) => {
            const selected = item === kind;
            return (
              <button
                key={item}
                type="button"
                aria-pressed={selected}
                onClick={() => {
                  onPick(item);
                  setOpen(false);
                }}
                className={`inline-flex h-11 items-center gap-2 rounded-full pl-3 pr-4 text-[14px] text-ink transition duration-200 ease-soft active:scale-[0.97] ${
                  selected ? "bg-glass-strong font-bold ring-2 ring-inset ring-accent" : "font-medium hover:bg-glass-strong"
                }`}
              >
                <Icon name={KIND_ICON[item]} size={20} />
                {KIND_LABEL[item]}
              </button>
            );
          })}
        </div>
      )}
      {/* 안내 말풍선: 자리를 차지하지 않게 버튼 아래에 띄우고, 누르는 것을 막지 않습니다. 읽어 주는 프로그램에는 버튼 이름으로 충분해 숨깁니다 */}
      {/* 휴대폰: 버튼 아래에는 제목이 있어 가리므로, 버튼 오른쪽(소리 버튼과의 사이)에 한 줄로 띄웁니다.
          자리가 좁아 글자 사이를 조금 좁히고, 380px 보다 좁은 화면에서는 글자를 한 단계 줄입니다 */}
      {!open && (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute left-full top-[22px] ml-1.5 -translate-y-1/2 whitespace-nowrap rounded-xl bg-glow px-2 py-1.5 text-[12px] font-bold leading-none tracking-[-0.04em] text-night-900 shadow-[0_6px_18px_var(--color-shade)] transition duration-500 ease-soft max-[380px]:pl-1.5 max-[380px]:pr-1 max-[380px]:text-[11px] max-[380px]:tracking-[-0.06em] sm:hidden ${
            coach ? "translate-x-0 opacity-100" : "-translate-x-1 opacity-0"
          }`}
        >
          {others}도 있어요
          {/* 말풍선 왼쪽 끝이 둥글어서(높이의 절반만큼) 꼬리를 가장자리에 딱 맞추면 위아래 모서리가 떠 보입니다.
              꼬리를 4px 길게 만들어 그만큼 말풍선 안으로 겹쳐 넣습니다 (같은 색이라 이음매가 보이지 않음). 밖으로 나오는 길이는 6px 그대로 */}
          <span className="absolute right-[calc(100%-4px)] top-1/2 size-0 -translate-y-1/2 border-y-[6px] border-r-[10px] border-y-transparent border-r-glow" />
        </span>
      )}
      {/* 넓은 화면: 버튼 아래 (제목은 화면 가운데라 겹치지 않습니다). 말풍선과 버튼 사이는 꼬리 길이(6px)와 같게 두어 꼬리 끝이 버튼에 닿습니다 */}
      {!open && (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute left-1 top-full mt-1.5 hidden whitespace-nowrap rounded-xl bg-glow px-2.5 py-1 text-[13px] font-bold text-night-900 shadow-[0_6px_18px_var(--color-shade)] transition duration-500 ease-soft sm:block ${
            coach ? "translate-y-0 opacity-100" : "-translate-y-1 opacity-0"
          }`}
        >
          {others}도 있어요
          <span className="absolute bottom-full left-4 size-0 border-x-[6px] border-b-[6px] border-x-transparent border-b-glow" />
        </span>
      )}
    </div>
  );
}
