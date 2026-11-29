"use client";

// 축하 종이 조각: 화면 위에서 한 번 흩날리고 사라집니다 (스노우볼이 마음으로 가득 찼을 때, 김미영)
// 화면 전체를 덮지만 누르는 것을 막지 않고, "움직임 줄이기"를 켠 기기에서는 보이지 않습니다 (globals.css 의 .confetti-piece).
// 다시 흩날리려면 key 를 바꿔 새로 그립니다.

import type { CSSProperties } from "react";
import { createPortal } from "react-dom";

const COLORS = ["#f2c46d", "#ff7a85", "#ffffff", "#8fd3b6", "#9db8ff"];

// 조각마다 자리 · 빠르기 · 크기를 다르게. 그릴 때마다 같은 값이 나오도록 번호로 정합니다
const spread = (i: number, n: number) => {
  const x = Math.sin((i + 1) * n) * 10000;
  return x - Math.floor(x);
};
const PIECES = Array.from({ length: 70 }, (_, i) => ({
  left: spread(i, 12.9898) * 100,
  delay: spread(i, 78.233) * 1.6,
  duration: 3 + spread(i, 37.719) * 2.2,
  size: 8 + spread(i, 4.1) * 8,
  spin: Math.round((spread(i, 9.7) - 0.5) * 1440),
  drift: Math.round((spread(i, 5.3) - 0.5) * 140),
  color: COLORS[i % COLORS.length],
  round: i % 3 === 0,
}));

export default function Celebrate() {
  if (typeof document === "undefined") return null;
  return createPortal(
    <div className="pointer-events-none fixed inset-0 z-40 overflow-hidden" aria-hidden="true">
      {PIECES.map((piece, i) => (
        <span
          key={i}
          className="confetti-piece absolute top-0 block"
          style={
            {
              left: `${piece.left}%`,
              width: piece.size,
              height: piece.round ? piece.size : piece.size * 1.6,
              borderRadius: piece.round ? "50%" : 2,
              background: piece.color,
              animationDelay: `${piece.delay}s`,
              animationDuration: `${piece.duration}s`,
              "--spin": `${piece.spin}deg`,
              "--drift": `${piece.drift}px`,
            } as CSSProperties
          }
        />
      ))}
    </div>,
    document.body,
  );
}
