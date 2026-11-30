"use client";

// 08 내 스노우볼로 들어가기 (/login)
// 다른 화면과 같은 무대(Stage)를 씁니다.
//  1) ID + 비밀번호로 들어갑니다. 같은 ID 로 테마(크리스마스 · 생일 · 새해)마다 스노우볼이 따로 있습니다 (차명근, 2026-11-29)
//     - ID 를 아는 경우(/login?nickname=…, 친구 화면의 "이 스노우볼의 주인이에요"에서 옴): 그 스노우볼을 보여 주고 ID 를 채워 둡니다.
//  2) 들어가면 "내 스노우볼" 목록을 2칸으로 보여 줍니다. 테마별 대표 그림 · 명판 이름 · 달린 수.
//     같은 테마도 여러 개(친구용 · 직장 동료용 등) 가질 수 있고, 맨 뒤의 "＋ 테마" 칸으로 같은 ID 로 하나 더 만듭니다(/new?kind=…&id=…).
//  - 받은 기념 메시지에서 왔으면(/login?gift=<번호>) 목록에서 고른 스노우볼에 그 오너먼트를 답니다 (FEEDBACK F1).
// DB 호출: openAccount(ID + 비밀번호 → 그 ID 의 스노우볼과 주인 토큰들), saveOwnerToken(ID · 테마별).

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useLayoutEffect, useState, type FormEvent } from "react";
import Stage from "@/components/stage/Stage";
import StageFallback from "@/components/stage/StageFallback";
import { Button, ButtonLink } from "@/components/ui/Button";
import { addGiftToGlobe, getGlobe, openAccount, openFailureMessage, openToss, type AccountGlobe, type Globe } from "@/lib/api";
import { linkDeviceGlobes, ownerKey } from "@/lib/toss-owner";
import { giftPath, IS_AIT } from "@/lib/ait";
import { giftParam, withGift } from "@/lib/gift-link";
import { globePath, saveOwnerToken } from "@/lib/owner-token";
import { AVAILABLE_KINDS, DEFAULT_THEME, defaultTheme, KIND_LABEL, parseTheme, toKind, type GlobeKind } from "@/lib/theme";
import { globeName } from "@/components/friend/FriendFlow";
import { FORM_ID } from "./NameplateForm";

const COLUMN = "w-[232px] max-w-full sm:w-[264px]"; // 03 과 같은 기둥 너비

const linkClass =
  "pointer-events-auto -my-1.5 inline-flex min-h-11 items-center px-3 text-[13px] text-ink-sub underline underline-offset-4 hover:text-ink";

// 받침대 위에 겹쳐도 잘 보이도록 진한 바탕 + 밝은 테두리 (03 만들기와 같은 모양)
const fieldClass =
  "h-12 w-full rounded-full border border-ink/45 bg-night-900/85 px-5 text-base text-ink shadow-[0_6px_20px_rgba(0,0,0,0.45)] outline-none backdrop-blur-md placeholder:text-ink-sub focus:border-ink focus:ring-2 focus:ring-ink";

// 테마별 대표 그림 (스노우볼만, 배경 투명)
const THUMB: Record<GlobeKind, string> = { christmas: "/thumbs/christmas.webp", birthday: "/thumbs/birthday.webp", newyear: "/thumbs/newyear.webp" };

type Account = { id: string; globes: AccountGlobe[] };

export default function LoginView() {
  const router = useRouter();
  const search = useSearchParams();
  const known = (search.get("nickname") ?? "").trim();
  const knownKind = search.get("kind") ? toKind(search.get("kind")) : null;
  // 같은 테마의 몇 번째 스노우볼에서 왔는지 (?n=2). 없으면 첫 번째 (김미영)
  const knownSlot = Number(search.get("n")) > 1 ? Math.floor(Number(search.get("n"))) : null;
  const gift = giftParam(search);
  const [globe, setGlobe] = useState<Globe | null>(null);
  const [loginId, setLoginId] = useState(known);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [account, setAccount] = useState<Account | null>(null); // 들어간 뒤: 내 스노우볼 목록
  const [picking, setPicking] = useState(""); // 기념 메시지를 다는 중인 스노우볼 (테마-번호)

  // ID 를 알면 그 스노우볼을 불러와 실제 모습으로 보여 줍니다 (메시지 내용은 오지 않음)
  useEffect(() => {
    if (!known) return;
    let alive = true;
    getGlobe(known, knownKind, knownSlot).then((result) => {
      if (alive && result.ok && result.data) setGlobe(result.data);
    });
    return () => {
      alive = false;
    };
  }, [known, knownKind, knownSlot]);

  // 앱인토스 번들: ID + 비밀번호 입력 없이, 토스 계정(주인 키)에 묶인 스노우볼 목록을 바로 엽니다 (자체 로그인 금지 검수 반려, 차명근 2026-11-30)
  // 예전에 비밀번호로 만든 사람은 이 기기에 남은 주인 토큰으로 먼저 토스 계정에 묶습니다 (lib/toss-owner.ts)
  const [tossTry, setTossTry] = useState(0);
  useEffect(() => {
    if (!IS_AIT) return;
    let alive = true;
    (async () => {
      setError("");
      const key = await ownerKey();
      await linkDeviceGlobes(key);
      const result = await openToss(key);
      if (!alive) return;
      if (!result.ok) return setError(result.message);
      const globes = result.data.globes ?? [];
      for (const item of globes) if (item.nickname) saveOwnerToken(item.nickname, item.owner_token, item.kind, item.slot);
      // "이 스노우볼의 주인이에요"로 왔고 그 스노우볼이 내 것이면 목록을 거치지 않고 바로 엽니다
      if (!gift && known) {
        const kind = knownKind ?? "christmas";
        const slot = knownSlot ?? 1;
        const mine = globes.find((item) => item.nickname === known.toLowerCase() && item.kind === kind && item.slot === slot);
        if (mine) return router.push(globePath(known.toLowerCase(), kind, slot));
      }
      setAccount({ id: globes[0]?.nickname ?? "", globes });
    })();
    return () => {
      alive = false;
    };
  }, [tossTry, gift, known, knownKind, knownSlot, router]);

  // 이 화면을 떠날 때 비밀번호 · 오류 문구 · 목록을 비웁니다. (FEEDBACK A1)
  // Next.js 는 떠난 화면을 지우지 않고 숨겨 두었다가 돌아오면 그대로 다시 보여 줍니다.
  useLayoutEffect(() => {
    return () => {
      setBusy(false);
      setPassword("");
      setError("");
      setAccount(null);
      setPicking("");
    };
  }, []);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    const id = loginId.trim().toLowerCase();
    if (!id) return setError("ID를 적어 주세요.");
    if (password.length < 4) return setError("비밀번호는 4자 이상으로 적어 주세요.");

    setBusy(true);
    setError("");
    const result = await openAccount(id, password);
    setBusy(false);
    if (!result.ok) return setError(result.message);
    if (!result.data.ok) {
      setPassword("");
      return setError(openFailureMessage(result.data));
    }
    const globes = result.data.globes ?? [];
    for (const item of globes) saveOwnerToken(result.data.nickname, item.owner_token, item.kind, item.slot);
    setPassword("");
    // "이 스노우볼의 주인이에요"로 왔으면(그 ID 로 들어왔을 때) 목록에서 다시 고르게 하지 않고 보던 스노우볼을 바로 엽니다 (김미영)
    // 기념 메시지를 들고 왔을 때는 달 곳을 골라야 하므로 목록을 보여 줍니다
    if (!gift && known && result.data.nickname === known.toLowerCase() && (globe || knownKind)) {
      const kind = globe?.kind ?? knownKind ?? "christmas";
      const slot = globe?.slot ?? knownSlot ?? 1;
      if (globes.some((item) => item.kind === kind && item.slot === slot)) return router.push(globePath(result.data.nickname, kind, slot));
    }
    setAccount({ id: result.data.nickname, globes });
  };

  // 목록에서 스노우볼을 고름. 기념 메시지를 들고 왔으면 거기에 달고 갑니다
  const open = async (item: AccountGlobe) => {
    if (!account || picking) return;
    const nick = item.nickname ?? account.id; // 앱인토스 목록은 ID 가 여럿일 수 있습니다
    if (!gift) return router.push(globePath(nick, item.kind, item.slot));
    setPicking(`${nick}-${item.kind}-${item.slot}`);
    const added = await addGiftToGlobe(gift, nick, item.owner_token);
    setPicking("");
    if (!added.ok) return setError(added.message);
    router.push(withGift(globePath(nick, item.kind, item.slot), added.data.already ? "already" : "added"));
  };

  if (account) {
    const theme = parseTheme(account.globes[0]?.theme ?? {});
    return (
      <Stage
        theme={theme}
        scene={<StageFallback poster={false} kind={theme.kind} />}
        title="내 스노우볼"
        subtitle={
          gift
            ? "받은 메시지를 달 스노우볼을 골라 주세요"
            : IS_AIT
              ? account.globes.length
                ? "토스 계정에 저장된 스노우볼이에요"
                : "아직 만든 스노우볼이 없어요. 하나 만들어 보세요"
              : `ID ${account.id} · 같은 테마도 여러 개 만들 수 있어요`
        }
        onBack={IS_AIT ? undefined : () => setAccount(null)}
        below={
          // 앱인토스 번들은 토스 계정 하나로 열려서 "다른 ID"가 없습니다
          IS_AIT ? undefined : (
            <button type="button" onClick={() => setAccount(null)} className={linkClass}>
              다른 ID로 들어가기
            </button>
          )
        }
      >
        <div className="pointer-events-auto flex w-full max-w-[480px] animate-rise flex-col items-center gap-3">
          <ul className="grid max-h-[min(62dvh,560px)] w-full grid-cols-2 gap-3 overflow-y-auto p-1">
            {account.globes.map((item) => {
              const id = `${item.nickname ?? account.id}-${item.kind}-${item.slot}`;
              const name = globeName({ title: item.title, nickname: item.nickname ?? account.id });
              return (
                <li key={id}>
                  <button
                    type="button"
                    onClick={() => open(item)}
                    disabled={!!picking}
                    className="glass flex h-full min-h-[180px] w-full flex-col items-center gap-1.5 rounded-3xl p-3 text-center transition duration-200 ease-soft hover:bg-glass-strong active:scale-[0.98] disabled:opacity-60"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- 작은 고정 그림이라 일반 img 로 둡니다 */}
                    <img src={THUMB[item.kind]} alt="" width={240} height={240} className="aspect-square w-full max-w-[150px] object-contain" />
                    <span className="w-full truncate text-sm font-bold text-ink">{name}</span>
                    <span className="text-xs text-ink-sub">
                      {KIND_LABEL[item.kind]} · {item.ornament_count}개 달림{picking === id ? " · 다는 중" : ""}
                    </span>
                  </button>
                </li>
              );
            })}
            {/* 같은 ID 로 하나 더 만들기: 테마마다 한 칸 (같은 테마도 여러 개 만들 수 있음) */}
            {AVAILABLE_KINDS.map((kind) => {
              const href = account.id ? `/new?kind=${kind}&id=${encodeURIComponent(account.id)}` : `/new?kind=${kind}`;
              const has = account.globes.some((g) => g.kind === kind);
              return (
                <li key={`new-${kind}`}>
                  <Link
                    href={gift ? withGift(href, gift) : href}
                    className="glass flex h-full min-h-[120px] flex-col items-center justify-center gap-1.5 rounded-3xl border border-dashed border-glass-border p-3 text-center text-ink-sub transition duration-200 ease-soft hover:bg-glass-strong hover:text-ink"
                  >
                    <span className="text-2xl leading-none" aria-hidden="true">
                      ＋
                    </span>
                    <span className="text-sm font-bold text-ink">{KIND_LABEL[kind]} 스노우볼</span>
                    <span className="text-xs">{has ? "하나 더 만들기" : IS_AIT ? "새로 만들기" : "같은 ID로 만들기"}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
          <p role="alert" className="min-h-5 text-center text-sm text-danger">
            {error}
          </p>
        </div>
      </Stage>
    );
  }

  // 앱인토스 번들: 목록을 불러오는 중이거나 불러오지 못했을 때 (입력 칸은 보여 주지 않습니다)
  if (IS_AIT) {
    return (
      <Stage
        theme={knownKind ? defaultTheme(knownKind) : DEFAULT_THEME}
        scene={<StageFallback poster={false} kind={knownKind ?? "christmas"} message={error ? undefined : "내 스노우볼을 불러오고 있어요"} />}
        title="내 스노우볼"
        subtitle={error || "토스 계정에 저장된 스노우볼을 찾고 있어요"}
      >
        {error ? (
          <div className="pointer-events-auto flex items-center gap-3">
            <Button onClick={() => setTossTry((n) => n + 1)}>다시 시도하기</Button>
          </div>
        ) : null}
      </Stage>
    );
  }

  const shown = known && globe;
  const title = shown ? globeName(globe) : "내 스노우볼로 들어가기";
  const newPath = knownKind && knownKind !== "christmas" ? `/new?kind=${knownKind}` : "/new";
  const subtitle = gift ? "ID와 비밀번호를 넣고, 받은 메시지를 달 스노우볼을 골라 주세요" : "만들 때 정한 ID와 비밀번호를 적어 주세요";

  return (
    <Stage
      theme={shown ? parseTheme(globe.theme) : knownKind ? defaultTheme(knownKind) : DEFAULT_THEME}
      ornaments={shown ? globe.ornaments : undefined}
      title={title}
      subtitle={subtitle}
      plateText={shown ? globeName(globe) : "내 스노우볼"}
      lockFront
      liftOnKeyboard
      layout={{ desktop: { centerFromTop: 0.4 }, mobile: { centerFromTop: 0.4 } }}
      below={
        // 받은 기념 메시지의 주제(?kind=)로 왔으면 그 주제로 만들기를 시작합니다 (김미영 점검 4번, 차명근)
        <Link href={gift ? withGift(newPath, gift) : newPath} className={linkClass}>
          아직 스노우볼이 없어요
        </Link>
      }
    >
      {/* 입력칸 뒤에 반투명 카드: 생일처럼 밝은 배경에서도 글자가 읽히게. 테마의 바탕색(night-900)을 써서 밤 테마는 짙은 회색, 생일은 밝은 회색이 됩니다 (차명근) */}
      <form id={FORM_ID} onSubmit={submit} noValidate className="pointer-events-auto flex w-full max-w-[320px] animate-rise flex-col items-center gap-3 rounded-3xl bg-night-900/65 px-4 py-4 backdrop-blur-md sm:max-w-[340px]">
        <label className={`${COLUMN} flex flex-col gap-2`}>
          <span className="sr-only">ID</span>
          <input
            value={loginId}
            onChange={(e) => setLoginId(e.target.value)}
            maxLength={20}
            autoFocus={!known}
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="ID"
            className={fieldClass}
          />
        </label>
        <label className={`${COLUMN} flex flex-col gap-2`}>
          {/* 받침대 위에 겹치는 자리라 글자 이름표 대신 칸 안 안내로 보여 줍니다 */}
          <span className="sr-only">비밀번호</span>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            maxLength={24}
            autoFocus={!!known}
            autoComplete="current-password"
            placeholder="비밀번호 (4자 이상)"
            className={fieldClass}
          />
        </label>

        <p role="alert" className="min-h-5 text-center text-sm text-danger kb:min-h-0">
          {error}
        </p>

        <div className="flex items-center gap-3">
          {/* 앱인토스 번들: 토스 네비게이션 바의 뒤로 가기와 겹치지 않게 숨깁니다 (검수 반려 사유) */}
          {IS_AIT ? null : (
            <ButtonLink variant="secondary" icon="arrow-left" href={gift ? giftPath(gift) : known && globe ? globePath(known, globe.kind, globe.slot) : "/"}>
              돌아가기
            </ButtonLink>
          )}
          <Button type="submit" disabled={busy}>
            {busy ? "확인하고 있어요" : "들어가기"}
          </Button>
        </div>
      </form>
    </Stage>
  );
}
