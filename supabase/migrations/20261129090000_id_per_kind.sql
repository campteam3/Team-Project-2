-- 같은 ID 로 테마(크리스마스 · 생일 · 새해)마다 스노우볼을 하나씩 (차명근, 2026-11-29)
--
-- 지금까지는 nickname 이 전체에서 하나뿐이라, 크리스마스 스노우볼을 만든 사람은 같은 이름으로 생일 · 새해를 만들 수 없었고,
-- 이름이 같은 다른 사람도 그 이름을 쓸 수 없었습니다. 이제
--   - nickname 칸은 "ID"(주소 · 로그인)로 쓰고, "ID + 테마"가 하나뿐이면 됩니다.
--   - 명판에 보이는 이름은 title 칸입니다(겹쳐도 됨). 화면에서 받은 닉네임으로 채웁니다.
--   - 같은 ID 의 스노우볼은 비밀번호를 함께 씁니다. 새 테마를 만들 때 처음 만든 비밀번호가 맞아야 합니다.
--   - 테마를 넘기지 않으면 예전처럼 동작합니다(크리스마스를 먼저, 없으면 그 ID 의 첫 스노우볼). 이미 보낸 링크가 그대로 열립니다.
--
-- 바뀌는 함수
--   create_globe(p_nickname, p_password, p_title?, p_theme?) : 테마는 p_theme.kind. 이미 있는 ID 면 비밀번호를 확인하고 그 ID 에 새 테마를 더함.
--       실패는 오류 대신 { ok: false, reason } 로 돌려줌(틀린 횟수를 저장해야 해서): nickname_taken(비밀번호가 다름) · globe_exists(그 테마가 이미 있음) · locked
--   get_globe(p_nickname, p_kind?)            : 결과에 kind 를 더함
--   add_ornament(…, p_kind?)                  : 그 테마의 스노우볼에 달기
--   get_messages(p_nickname, p_owner_token, p_kind?) : p_kind 를 주면 토큰의 스노우볼이 그 테마여야 함
--   open_account(p_nickname, p_password)      : 새 함수. ID + 비밀번호로 그 ID 의 스노우볼 목록과 각 주인 토큰
--   open_globe                                : 예전 화면을 위해 남김(크리스마스를 먼저 엶)

-- ── 표 ────────────────────────────────────────────────────
alter table snowglobe.globes add column kind text not null default 'christmas';
update snowglobe.globes set kind = theme ->> 'kind' where theme ->> 'kind' in ('birthday', 'newyear');
alter table snowglobe.globes add constraint globes_kind_check check (kind in ('christmas', 'birthday', 'newyear'));
alter table snowglobe.globes drop constraint globes_nickname_key;
alter table snowglobe.globes add constraint globes_nickname_kind_key unique (nickname, kind);

-- ── 내부 도우미 ───────────────────────────────────────────
-- ID(+테마)로 스노우볼 찾기. 테마가 없으면 크리스마스를 먼저, 없으면 먼저 만든 것.
create or replace function snowglobe.find_globe_id(p_nickname text, p_kind text default null)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select g.id
  from snowglobe.globes g
  where g.nickname = lower(btrim(coalesce(p_nickname, '')))
    and (p_kind is null or g.kind = p_kind)
  order by (g.kind = 'christmas') desc, g.created_at
  limit 1;
$$;

create or replace function snowglobe.globe_json(p_globe_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'nickname', g.nickname,
    'kind', g.kind,
    'title', g.title,
    'theme', g.theme,
    'created_at', g.created_at,
    'ornaments', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', o.id,
          'sender_name', o.sender_name,
          'shape', o.shape,
          'color', o.color,
          'position', o.position,
          'created_at', o.created_at
        )
        order by o.created_at
      )
      from snowglobe.ornaments o
      where o.globe_id = g.id
    ), '[]'::jsonb)
  )
  from snowglobe.globes g
  where g.id = p_globe_id;
$$;

revoke all on function snowglobe.find_globe_id(text, text) from public, anon, authenticated;
revoke all on function snowglobe.globe_json(uuid) from public, anon, authenticated;

-- ── 공개 함수 ─────────────────────────────────────────────
drop function snowglobe.get_globe(text);
create function snowglobe.get_globe(p_nickname text, p_kind text default null)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select snowglobe.globe_json(snowglobe.find_globe_id(p_nickname, p_kind));
$$;

create or replace function snowglobe.create_globe(
  p_nickname text,
  p_password text,
  p_title text default null,
  p_theme jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_nickname text := lower(btrim(coalesce(p_nickname, '')));
  v_title    text := btrim(coalesce(p_title, ''));
  v_password text := coalesce(p_password, '');
  v_theme    jsonb := coalesce(p_theme, '{}'::jsonb);
  v_kind     text := case when p_theme ->> 'kind' in ('birthday', 'newyear') then p_theme ->> 'kind' else 'christmas' end;
  v_first    snowglobe.globes;
  v_hash     text;
  v_id       uuid;
  v_fail     integer;
begin
  if not snowglobe.is_valid_nickname(v_nickname) then
    raise exception 'invalid_nickname';
  end if;
  if v_title = '' then
    v_title := v_nickname;
  end if;
  if char_length(v_title) > 30 then
    raise exception 'invalid_title';
  end if;
  -- bcrypt 는 72바이트까지만 쓰므로 그 안으로 제한한다.
  if char_length(v_password) < 4 or octet_length(v_password) > 72 then
    raise exception 'invalid_password_format';
  end if;
  if octet_length(v_theme::text) > 2000 then
    raise exception 'invalid_theme';
  end if;

  -- 이미 있는 ID: 처음 만든 비밀번호가 맞아야 새 테마를 더한다. 틀린 횟수는 열기(open_account)와 같이 센다.
  select * into v_first
  from snowglobe.globes g
  where g.nickname = v_nickname
  order by g.created_at
  limit 1
  for update;

  if found then
    if exists (select 1 from snowglobe.globes g where g.nickname = v_nickname and g.locked_until > now()) then
      return jsonb_build_object('ok', false, 'reason', 'locked');
    end if;
    if v_first.password_hash <> extensions.crypt(v_password, v_first.password_hash) then
      v_fail := v_first.failed_attempts + 1;
      if v_fail >= 5 then
        update snowglobe.globes g set failed_attempts = 0, locked_until = now() + interval '10 minutes' where g.nickname = v_nickname;
        return jsonb_build_object('ok', false, 'reason', 'locked');
      end if;
      update snowglobe.globes g set failed_attempts = v_fail where g.nickname = v_nickname;
      return jsonb_build_object('ok', false, 'reason', 'nickname_taken');
    end if;
    if exists (select 1 from snowglobe.globes g where g.nickname = v_nickname and g.kind = v_kind) then
      return jsonb_build_object('ok', false, 'reason', 'globe_exists');
    end if;
    update snowglobe.globes g set failed_attempts = 0, locked_until = null where g.nickname = v_nickname;
    v_hash := v_first.password_hash;
  else
    v_hash := extensions.crypt(v_password, extensions.gen_salt('bf', 10));
  end if;

  begin
    insert into snowglobe.globes (nickname, kind, title, theme, password_hash)
    values (v_nickname, v_kind, v_title, v_theme, v_hash)
    returning id into v_id;
  exception when unique_violation then
    return jsonb_build_object('ok', false, 'reason', 'nickname_taken');
  end;

  return jsonb_build_object('ok', true, 'nickname', v_nickname, 'kind', v_kind, 'owner_token', snowglobe.new_owner_token(v_id));
end;
$$;

-- ID + 비밀번호로 그 ID 의 스노우볼을 모두 엽니다. 비밀번호가 틀려도 오류 없이 결과로 알려 줍니다(틀린 횟수 저장).
create or replace function snowglobe.open_account(p_nickname text, p_password text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_nickname text := lower(btrim(coalesce(p_nickname, '')));
  v_first    snowglobe.globes;
  v_locked   timestamptz;
  v_fail     integer;
begin
  select * into v_first
  from snowglobe.globes g
  where g.nickname = v_nickname
  order by g.created_at
  limit 1
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'reason', 'globe_not_found');
  end if;

  select max(g.locked_until) into v_locked from snowglobe.globes g where g.nickname = v_nickname;
  if v_locked is not null and v_locked > now() then
    return jsonb_build_object('ok', false, 'reason', 'locked', 'retry_after_seconds', ceil(extract(epoch from v_locked - now()))::integer);
  end if;

  if v_first.password_hash = extensions.crypt(coalesce(p_password, ''), v_first.password_hash) then
    update snowglobe.globes g set failed_attempts = 0, locked_until = null where g.nickname = v_nickname;
    return jsonb_build_object(
      'ok', true,
      'nickname', v_nickname,
      'globes', (
        select jsonb_agg(
          jsonb_build_object(
            'kind', g.kind,
            'title', g.title,
            'theme', g.theme,
            'ornament_count', (select count(*) from snowglobe.ornaments o where o.globe_id = g.id),
            'owner_token', snowglobe.new_owner_token(g.id)
          )
          order by array_position(array['christmas', 'birthday', 'newyear'], g.kind)
        )
        from snowglobe.globes g
        where g.nickname = v_nickname
      )
    );
  end if;

  v_fail := v_first.failed_attempts + 1;
  if v_fail >= 5 then
    update snowglobe.globes g set failed_attempts = 0, locked_until = now() + interval '10 minutes' where g.nickname = v_nickname;
    return jsonb_build_object('ok', false, 'reason', 'locked', 'retry_after_seconds', 600);
  end if;
  update snowglobe.globes g set failed_attempts = v_fail where g.nickname = v_nickname;
  return jsonb_build_object('ok', false, 'reason', 'invalid_password', 'attempts_left', 5 - v_fail);
end;
$$;

-- 예전 화면용: 크리스마스를 먼저 엽니다
create or replace function snowglobe.open_globe(p_nickname text, p_password text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_globe snowglobe.globes;
begin
  select * into v_globe
  from snowglobe.globes g
  where g.id = snowglobe.find_globe_id(p_nickname, null)
  for update;

  if v_globe.id is null then
    return jsonb_build_object('ok', false, 'reason', 'globe_not_found');
  end if;

  if v_globe.locked_until is not null and v_globe.locked_until > now() then
    return jsonb_build_object('ok', false, 'reason', 'locked', 'retry_after_seconds', ceil(extract(epoch from v_globe.locked_until - now()))::integer);
  end if;

  if v_globe.password_hash = extensions.crypt(coalesce(p_password, ''), v_globe.password_hash) then
    update snowglobe.globes g set failed_attempts = 0, locked_until = null where g.id = v_globe.id;
    return jsonb_build_object('ok', true, 'owner_token', snowglobe.new_owner_token(v_globe.id));
  end if;

  if v_globe.failed_attempts + 1 >= 5 then
    update snowglobe.globes g set failed_attempts = 0, locked_until = now() + interval '10 minutes' where g.id = v_globe.id;
    return jsonb_build_object('ok', false, 'reason', 'locked', 'retry_after_seconds', 600);
  end if;

  update snowglobe.globes g set failed_attempts = g.failed_attempts + 1 where g.id = v_globe.id;
  return jsonb_build_object('ok', false, 'reason', 'invalid_password', 'attempts_left', 5 - (v_globe.failed_attempts + 1));
end;
$$;

drop function snowglobe.add_ornament(text, text, text, text, text, jsonb);
create function snowglobe.add_ornament(
  p_nickname text,
  p_sender_name text,
  p_message text,
  p_shape text default 'ball',
  p_color text default '#e5484d',
  p_position jsonb default null,
  p_kind text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_globe_id uuid := snowglobe.find_globe_id(p_nickname, p_kind);
  v_sender   text := btrim(coalesce(p_sender_name, ''));
  v_message  text := btrim(coalesce(p_message, ''));
  v_shape    text := btrim(coalesce(p_shape, 'ball'));
  v_color    text := coalesce(p_color, '#e5484d');
  v_row      snowglobe.ornaments;
begin
  if v_globe_id is null then
    raise exception 'globe_not_found';
  end if;
  if char_length(v_sender) not between 1 and 20 then
    raise exception 'invalid_sender_name';
  end if;
  if char_length(v_message) not between 1 and 200 then
    raise exception 'invalid_message';
  end if;
  if char_length(v_shape) not between 1 and 30 then
    raise exception 'invalid_shape';
  end if;
  if v_color !~ '^#[0-9a-fA-F]{6}$' then
    raise exception 'invalid_color';
  end if;
  if p_position is not null and octet_length(p_position::text) > 200 then
    raise exception 'invalid_position';
  end if;

  if (select count(*) from snowglobe.ornaments o where o.globe_id = v_globe_id) >= 39 then
    raise exception 'globe_full';
  end if;
  if (
    select count(*) from snowglobe.ornaments o
    where o.globe_id = v_globe_id and o.created_at > now() - interval '1 minute'
  ) >= 10 then
    raise exception 'too_many_requests';
  end if;

  insert into snowglobe.ornaments (globe_id, sender_name, message, shape, color, position)
  values (v_globe_id, v_sender, v_message, v_shape, v_color, p_position)
  returning * into v_row;

  return jsonb_build_object(
    'id', v_row.id,
    'sender_name', v_row.sender_name,
    'shape', v_row.shape,
    'color', v_row.color,
    'position', v_row.position,
    'created_at', v_row.created_at
  );
end;
$$;

drop function snowglobe.get_messages(text, text);
create function snowglobe.get_messages(p_nickname text, p_owner_token text, p_kind text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_globe_id uuid := snowglobe.owner_globe_id(p_nickname, p_owner_token);
begin
  -- 같은 ID 의 다른 테마 토큰으로는 이 테마의 메시지를 읽지 않습니다
  if p_kind is not null and not exists (select 1 from snowglobe.globes g where g.id = v_globe_id and g.kind = p_kind) then
    raise exception 'invalid_owner_token';
  end if;
  return coalesce((
    select jsonb_agg(
      jsonb_build_object(
        'id', o.id,
        'sender_name', o.sender_name,
        'message', o.message,
        'shape', o.shape,
        'color', o.color,
        'position', o.position,
        'created_at', o.created_at
      )
      order by o.created_at
    )
    from snowglobe.ornaments o
    where o.globe_id = v_globe_id
  ), '[]'::jsonb);
end;
$$;

create or replace function snowglobe.update_globe(p_nickname text, p_owner_token text, p_title text default null, p_theme jsonb default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_globe_id uuid := snowglobe.owner_globe_id(p_nickname, p_owner_token);
  v_title    text := btrim(p_title);
begin
  if v_title is not null and char_length(v_title) not between 1 and 30 then
    raise exception 'invalid_title';
  end if;
  if p_theme is not null and octet_length(p_theme::text) > 2000 then
    raise exception 'invalid_theme';
  end if;

  update snowglobe.globes g
  set title = coalesce(v_title, g.title),
      theme = coalesce(p_theme, g.theme)
  where g.id = v_globe_id;

  return snowglobe.globe_json(v_globe_id);
end;
$$;

revoke all on function snowglobe.get_globe(text, text) from public;
revoke all on function snowglobe.add_ornament(text, text, text, text, text, jsonb, text) from public;
revoke all on function snowglobe.get_messages(text, text, text) from public;
revoke all on function snowglobe.open_account(text, text) from public;
grant execute on function snowglobe.get_globe(text, text) to anon, authenticated, service_role;
grant execute on function snowglobe.add_ornament(text, text, text, text, text, jsonb, text) to anon, authenticated, service_role;
grant execute on function snowglobe.get_messages(text, text, text) to anon, authenticated, service_role;
grant execute on function snowglobe.open_account(text, text) to anon, authenticated, service_role;
