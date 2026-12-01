-- 앱인토스(토스 앱 안 미니앱)에서는 자체 로그인(ID + 비밀번호)을 쓸 수 없습니다 (검수 반려, 2026-11-30). 차명근
-- 그래서 토스 앱에서는 비밀번호 대신 토스가 주는 사용자 식별키(getAnonymousKey 의 hash)로 "내 스노우볼"을 묶습니다.
--   - globes.toss_key: 식별키를 그대로 두지 않고 hash_token 으로 바꾼 값만 저장합니다
--   - create_globe_toss: 비밀번호 없이 만들기. 같은 ID 로 더 만들 때는 그 ID 가 이 식별키에 묶여 있어야 합니다
--   - link_toss: 이 기기에 남아 있던 주인 토큰으로 "내 것"임을 확인한 뒤, 그 ID 의 스노우볼을 식별키에 묶습니다 (예전 사용자 옮기기)
--   - open_toss: 식별키에 묶인 스노우볼 목록과 주인 토큰 (내 스노우볼)
-- 웹(배포 주소)은 지금처럼 ID + 비밀번호를 씁니다. 토스 앱에서만 만든 ID 는 비밀번호가 없어 웹에서는 들어갈 수 없습니다.

alter table snowglobe.globes add column toss_key text;
create index globes_toss_key_idx on snowglobe.globes (toss_key) where toss_key is not null;

-- 식별키 값 확인: 비어 있거나 너무 짧거나 길면 받지 않습니다
create function snowglobe.toss_key_hash(p_key text)
returns text language plpgsql immutable security definer set search_path = '' as $$
declare v text := btrim(coalesce(p_key, ''));
begin
  if char_length(v) < 16 or char_length(v) > 200 then raise exception 'invalid_toss_key'; end if;
  return snowglobe.hash_token('toss:' || v);
end;
$$;
revoke all on function snowglobe.toss_key_hash(text) from public, anon, authenticated;

create function snowglobe.create_globe_toss(p_nickname text, p_toss_key text, p_title text default null, p_theme jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_key text := snowglobe.toss_key_hash(p_toss_key);
  v_nickname text := lower(btrim(coalesce(p_nickname, '')));
  v_title text := btrim(coalesce(p_title, ''));
  v_theme jsonb := coalesce(p_theme, '{}'::jsonb);
  v_kind text := case when p_theme ->> 'kind' in ('birthday', 'newyear') then p_theme ->> 'kind' else 'christmas' end;
  v_first snowglobe.globes; v_hash text; v_id uuid; v_slot integer;
begin
  if not snowglobe.is_valid_nickname(v_nickname) then raise exception 'invalid_nickname'; end if;
  if v_title = '' then v_title := v_nickname; end if;
  if char_length(v_title) > 30 then raise exception 'invalid_title'; end if;
  if octet_length(v_theme::text) > 2000 then raise exception 'invalid_theme'; end if;

  select * into v_first from snowglobe.globes g where g.nickname = v_nickname order by g.created_at limit 1 for update;
  if found then
    -- 이미 있는 ID: 이 식별키에 묶인 ID 일 때만 하나 더 만들 수 있습니다
    if not exists (select 1 from snowglobe.globes g where g.nickname = v_nickname and g.toss_key = v_key) then
      return jsonb_build_object('ok', false, 'reason', 'nickname_taken');
    end if;
    if (select count(*) from snowglobe.globes g where g.nickname = v_nickname) >= 20 then
      return jsonb_build_object('ok', false, 'reason', 'too_many_globes');
    end if;
    v_hash := v_first.password_hash;
  else
    -- 새 ID: 아무도 알 수 없는 비밀번호로 채워 둡니다 (웹의 ID + 비밀번호로는 들어갈 수 없음)
    v_hash := extensions.crypt(gen_random_uuid()::text || gen_random_uuid()::text, extensions.gen_salt('bf', 10));
  end if;

  select coalesce(max(g.slot), 0) + 1 into v_slot from snowglobe.globes g where g.nickname = v_nickname and g.kind = v_kind;
  begin
    insert into snowglobe.globes (nickname, kind, slot, title, theme, password_hash, toss_key)
    values (v_nickname, v_kind, v_slot, v_title, v_theme, v_hash, v_key) returning id into v_id;
  exception when unique_violation then
    return jsonb_build_object('ok', false, 'reason', 'nickname_taken');
  end;
  return jsonb_build_object('ok', true, 'nickname', v_nickname, 'kind', v_kind, 'slot', v_slot, 'owner_token', snowglobe.new_owner_token(v_id));
end;
$$;

-- 이 기기의 주인 토큰(유효한 것)으로 그 ID 의 스노우볼을 식별키에 묶습니다. 이미 다른 식별키에 묶인 스노우볼은 건드리지 않습니다.
create function snowglobe.link_toss(p_owner_token text, p_toss_key text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_key text := snowglobe.toss_key_hash(p_toss_key);
  v_nickname text; v_count integer;
begin
  select g.nickname into v_nickname
  from snowglobe.owner_sessions s join snowglobe.globes g on g.id = s.globe_id
  where s.token_hash = snowglobe.hash_token(coalesce(p_owner_token, '')) and s.expires_at > now();
  if v_nickname is null then return jsonb_build_object('ok', false, 'reason', 'invalid_owner_token'); end if;
  update snowglobe.globes g set toss_key = v_key where g.nickname = v_nickname and g.toss_key is null;
  get diagnostics v_count = row_count;
  return jsonb_build_object('ok', true, 'nickname', v_nickname, 'linked', v_count);
end;
$$;

-- 식별키에 묶인 스노우볼 목록 (여러 ID 일 수 있음). 각 스노우볼의 주인 토큰을 새로 줍니다.
create function snowglobe.open_toss(p_toss_key text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_key text := snowglobe.toss_key_hash(p_toss_key);
begin
  return jsonb_build_object('ok', true, 'globes', coalesce((
    select jsonb_agg(jsonb_build_object('nickname', g.nickname, 'kind', g.kind, 'slot', g.slot, 'title', g.title, 'theme', g.theme,
      'ornament_count', (select count(*) from snowglobe.ornaments o where o.globe_id = g.id),
      'owner_token', snowglobe.new_owner_token(g.id))
      order by g.created_at)
    from snowglobe.globes g where g.toss_key = v_key), '[]'::jsonb));
end;
$$;

revoke all on function snowglobe.create_globe_toss(text, text, text, jsonb) from public;
revoke all on function snowglobe.link_toss(text, text) from public;
revoke all on function snowglobe.open_toss(text) from public;
grant execute on function snowglobe.create_globe_toss(text, text, text, jsonb) to anon, authenticated;
grant execute on function snowglobe.link_toss(text, text) to anon, authenticated;
grant execute on function snowglobe.open_toss(text) to anon, authenticated;
