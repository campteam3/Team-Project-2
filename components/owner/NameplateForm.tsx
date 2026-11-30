"use client";

// 03 정보 입력 (시안 C = 시안 B 의 03: 받침대 명판이 곧 닉네임 입력칸)
//  - NameplateInput: 3D 받침대 명판 위치에 붙는 닉네임 입력칸 (Stage 의 plate 로 넘깁니다)
//  - NameplateForm: 받침대 아래 ID · 비밀번호 · 안내 · 버튼
// 닉네임은 명판에 새겨지는 이름이라 겹쳐도 되고, ID 는 주소 · 로그인에 쓰는 나만의 값입니다(같은 ID 로 테마마다 하나씩). 차명근
// 두 부분은 화면에서 떨어져 있지만 form 속성("owner-form")으로 하나의 폼입니다.
// 키보드가 올라오면(kb:) 이름표 · 안내 글을 숨겨, 명판 · 비밀번호 · 버튼이 보이는 영역 안에 들어오게 합니다.

import type { FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { IS_AIT } from "@/lib/ait";

export const FORM_ID = "owner-form";

// 03 은 가운데 한 줄 기둥으로 정렬합니다. 명판과 비밀번호 칸은 같은 너비를 씁니다.
const COLUMN = "w-[232px] max-w-full sm:w-[264px]"; // 휴대폰에서는 받침대가 작아져 기둥도 좁힙니다
// 명판은 기둥 너비에서 시작해, 닉네임이 길어지면 화면 너비 안에서 넓어집니다 (FEEDBACK A5: 글자가 잘리지 않게)
const PLATE = "min-w-[232px] max-w-[calc(100vw-2rem)] sm:min-w-[264px]";
const PLACEHOLDER = "닉네임 입력";

type InputProps = {
  value: string;
  onChange: (value: string) => void;
  prompt?: string; // 명판 위 말풍선 안내 (닉네임을 적기 전까지만 보입니다)
  srLabel?: string; // 화면 읽기 프로그램용 이름
};

// 명판이 입력칸이라는 것을 알아챌 수 있게 (FEEDBACK B2):
//  - 닉네임 자리는 명판 안의 밝은 칸 + 점선 밑줄로 "적는 곳"임을 보여 줍니다
//  - 비어 있는 동안에는 명판 위에 말풍선 안내가 뜹니다 (화면 크기와 상관없이)
export function NameplateInput({
  value,
  onChange,
  prompt = "여기에 닉네임을 새겨 주세요",
  srLabel = "닉네임 (명판에 새겨져요)",
}: InputProps) {
  // 닉네임이 길어지면 글자를 줄여 명판 안에 다 보이게 합니다 (최대 20자)
  const size = value.length > 14 ? "text-[13px]" : value.length > 8 ? "text-[15px]" : "text-lg";

  return (
    <div className="relative flex flex-col items-center">
      {!value && (
        <p
          className="off-plate pointer-events-none absolute bottom-full mb-3 animate-rise whitespace-nowrap rounded-full border border-glass-border bg-night-900/90 px-3.5 py-1.5 text-sm font-bold text-glow shadow-[0_6px_18px_rgba(0,0,0,0.45)]"
          aria-hidden="true"
        >
          {prompt}
          <span className="absolute left-1/2 top-full -mt-px size-0 -translate-x-1/2 border-x-[7px] border-t-[7px] border-x-transparent border-t-night-900/90" />
        </p>
      )}
      <label
        className={`${PLATE} ${size} flex h-[52px] cursor-text items-center justify-center gap-1.5 rounded-xl bg-plate px-3.5 shadow-[0_0_20px_rgba(248,227,176,0.55),0_6px_16px_rgba(0,0,0,0.28)] outline outline-2 outline-offset-2 outline-white focus-within:outline-[3px]`}
      >
        <span className="sr-only">{srLabel}</span>
        {/* 닉네임 칸: 안 보이는 글자(같은 내용)가 너비를 정하고, 입력칸이 그 너비를 그대로 씁니다. 그래서 적은 만큼만 넓어지고 잘리지 않습니다 */}
        <span className="inline-grid min-w-0 grid-cols-[minmax(0,1fr)] items-center overflow-hidden rounded-lg border-b-2 border-dashed border-night-900/50 bg-white/55 py-1 pl-2.5 pr-1.5 transition-colors duration-200 focus-within:border-solid focus-within:border-night-900 focus-within:bg-white/70">
          {/* 오른쪽에 반 글자만큼 여유를 둡니다. 너비가 글자와 딱 맞으면 아이폰에서 커서 자리만큼 글자가 밀려 왼쪽이 살짝 잘려 보입니다 */}
          <span className="invisible col-start-1 row-start-1 whitespace-pre pr-[0.5em] font-bold" aria-hidden="true">
            {value || PLACEHOLDER}
          </span>
          <input
            form={FORM_ID}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            maxLength={20}
            size={1}
            autoFocus
            autoComplete="nickname"
            autoCapitalize="none"
            spellCheck={false}
            placeholder={PLACEHOLDER}
            className="col-start-1 row-start-1 w-full min-w-0 bg-transparent font-bold text-night-900 caret-night-900 outline-none placeholder:font-medium placeholder:text-night-700/70"
          />
        </span>
        <span className="shrink-0 whitespace-nowrap font-medium text-night-700" aria-hidden="true">
          의 스노우볼
        </span>
      </label>
    </div>
  );
}

type FormProps = {
  loginId: string; // ID (주소 · 로그인)
  onLoginId: (value: string) => void;
  password: string;
  onPassword: (value: string) => void;
  nickname?: string;
  error: string;
  busy: boolean;
  onBack: () => void;
  onSubmit: () => void;
};

export default function NameplateForm({ loginId, onLoginId, password, onPassword, error, busy, onBack, onSubmit }: FormProps) {
  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSubmit();
  };
  const shown = loginId.trim().toLowerCase() || "ID";

  return (
    // 키 작은 화면 · 글자를 키운 휴대폰(카카오톡 안의 브라우저 등)에서 이 묶음이 높아지면 위의 명판을 덮어 닉네임을 못 적었습니다.
    // 그래서 칸 위 이름표는 늘 숨기고(칸 안 안내로 충분), 화면 높이가 760px 아래면 안내를 한 줄로 줄이고 간격을 좁힙니다 (차명근, 2026-11-29)
    // 입력칸 뒤에 반투명 카드: 생일처럼 밝은 배경에서도 글자가 읽히게. 테마의 바탕색(night-900)을 써서 밤 테마는 짙은 회색, 생일은 밝은 회색이 됩니다 (차명근)
    <form id={FORM_ID} onSubmit={submit} noValidate className="pointer-events-auto flex w-full max-w-[480px] flex-col items-center gap-3 rounded-3xl bg-night-900/85 px-4 py-4 backdrop-blur-md [@media(max-height:760px)]:gap-2 [@media(max-height:760px)]:py-3">
      {/* ID: 주소 · 로그인에 쓰는 나만의 값. 같은 ID 로 테마(크리스마스 · 생일 · 새해)마다 하나씩 만들 수 있습니다 (차명근) */}
      <label className={`${COLUMN} flex flex-col gap-2`}>
        <span className="sr-only">
          ID <span className="font-normal">(링크와 로그인에 써요)</span>
        </span>
        <input
          value={loginId}
          onChange={(e) => onLoginId(e.target.value)}
          maxLength={20}
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="나만의 고유 ID 설정"
          className="h-12 w-full rounded-full border border-ink/45 bg-night-900/85 px-5 text-base text-ink shadow-[0_6px_20px_rgba(0,0,0,0.45)] outline-none backdrop-blur-md placeholder:text-ink-sub focus:border-ink focus:ring-2 focus:ring-ink"
        />
      </label>
      {/* 앱인토스 번들은 비밀번호 칸이 없습니다: 토스 앱에서는 자체 로그인을 쓸 수 없어 토스 계정으로 묶습니다 (검수 반려, 차명근 2026-11-30) */}
      {IS_AIT ? null : (
      <label className={`${COLUMN} flex flex-col gap-2`}>
        {/* 넓은 화면에서는 이 자리가 받침대 위라 글자가 묻혀서, 이름표는 휴대폰에서만 보이고 칸 안 안내로 대신합니다 */}
        <span className="sr-only">
          비밀번호 <span className="font-normal">(4자 이상)</span>
        </span>
        <input
          type="password"
          value={password}
          onChange={(e) => onPassword(e.target.value)}
          maxLength={24}
          autoComplete="new-password"
          placeholder="비밀번호 (4자 이상)"
          // 받침대 위에 겹쳐도 잘 보이도록 진한 바탕 + 밝은 테두리 (08 로그인과 같은 모양)
          className="h-12 w-full rounded-full border border-ink/45 bg-night-900/85 px-5 text-base text-ink shadow-[0_6px_20px_rgba(0,0,0,0.45)] outline-none backdrop-blur-md placeholder:text-ink-sub focus:border-ink focus:ring-2 focus:ring-ink"
        />
      </label>
      )}

      {/* 안내 문구: 꼭 읽어야 하는 내용이라 본문 색 · 15px 로 또렷하게 (앱인토스 사용 피드백: 글자가 작고 흐려 읽기 어려움).
          글자가 커져도 좁은 휴대폰에서 줄이 늘지 않게 둘째 줄을 줄였습니다. 번들에서는 링크가 …/globe/ID 모양이 아니라 그 표기를 뺍니다 (차명근) */}
      <p className="text-balance text-center text-[15px] leading-[1.6] text-ink kb:hidden">
        {IS_AIT ? (
          <>
            <span className="block [@media(max-height:760px)]:hidden">ID는 내 스노우볼 링크의 이름이 돼요</span>
            <span className="block">토스 계정에 저장돼 다음에도 그대로 열려요</span>
          </>
        ) : (
          <>
            <span className="block [@media(max-height:760px)]:hidden">{`ID가 그대로 링크가 돼요 · …/globe/${shown}`}</span>
            <span className="block [@media(max-height:760px)]:hidden">같은 ID와 비밀번호로 더 만들 수 있어요</span>
            <span className="block">비밀번호는 잊으면 찾을 수 없어요</span>
          </>
        )}
      </p>

      <p role="alert" className="min-h-5 text-center text-sm text-danger kb:min-h-0 [@media(max-height:760px)]:min-h-0">
        {error}
      </p>

      <div className="flex items-center gap-3">
        {/* 앱인토스 번들: 토스 네비게이션 바의 뒤로 가기와 겹치지 않게 숨깁니다(검수 반려 사유). 토스 뒤로 가기가 같은 일을 합니다 (Stage 의 onBack) */}
        {IS_AIT ? null : (
          <Button variant="secondary" icon="arrow-left" onClick={onBack}>
            꾸미기로 돌아가기
          </Button>
        )}
        <Button type="submit" disabled={busy}>
          {busy ? "만들고 있어요" : "스노우볼 완성하기"}
        </Button>
      </div>
    </form>
  );
}
