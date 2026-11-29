-- 같은 ID · 같은 테마로도 스노우볼을 여러 개 (친구용 · 직장 동료용 등). 차명근, 2026-11-29
-- 20261129090000_id_per_kind.sql 에 이어서: 스노우볼마다 번호(slot)를 둡니다. ID + 테마 + 번호가 하나뿐이면 됩니다.
--   - 주소: /globe/아이디?kind=birthday&n=2 (번호 1 은 n 을 붙이지 않음 → 지금까지의 주소 그대로)
--   - create_globe: 같은 ID · 같은 테마가 이미 있으면 다음 번호로 하나 더 만듦(globe_exists 없앰). 한 ID 에 20개까지(too_many_globes)
--   - get_globe · add_ornament · get_messages: p_slot 추가(안 주면 그 테마의 첫 번째)
--   - open_account · get_globe 결과에 slot

alter table snowglobe.globes add column slot integer not null default 1 check (slot between 1 and 99);
alter table snowglobe.globes drop constraint globes_nickname_kind_key;
alter table snowglobe.globes add constraint globes_nickname_kind_slot_key unique (nickname, kind, slot);

drop function snowglobe.find_globe_id(text, text);
create function snowglobe.find_globe_id(p_nickname text, p_kind text default null, p_slot integer default null)
returns uuid language sql stable security definer set search_path = '' as $$
  select g.id from snowglobe.globes g
  where g.nickname = lower(btrim(coalesce(p_nickname, '')))
    and (p_kind is null or g.kind = p_kind)
    and (p_slot is null or g.slot = p_slot)
  order by (g.kind = 'christmas') desc, g.slot, g.created_at
  limit 1;
$$;
revoke all on function snowglobe.find_globe_id(text, text, integer) from public, anon, authenticated;

create or replace function snowglobe.globe_json(p_globe_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('nickname', g.nickname, 'kind', g.kind, 'slot', g.slot, 'title', g.title, 'theme', g.theme, 'created_at', g.created_at,
    'ornaments', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'sender_name', o.sender_name, 'shape', o.shape, 'color', o.color, 'position', o.position, 'created_at', o.created_at) order by o.created_at)
      from snowglobe.ornaments o where o.globe_id = g.id), '[]'::jsonb))
  from snowglobe.globes g where g.id = p_globe_id;
$$;

drop function snowglobe.get_globe(text, text);
create function snowglobe.get_globe(p_nickname text, p_kind text default null, p_slot integer default null)
returns jsonb language sql stable security definer set search_path = '' as $$
  select snowglobe.globe_json(snowglobe.find_globe_id(p_nickname, p_kind, p_slot));
$$;

create or replace function snowglobe.create_globe(p_nickname text, p_password text, p_title text default null, p_theme jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_nickname text := lower(btrim(coalesce(p_nickname, '')));
  v_title text := btrim(coalesce(p_title, ''));
  v_password text := coalesce(p_password, '');
  v_theme jsonb := coalesce(p_theme, '{}'::jsonb);
  v_kind text := case when p_theme ->> 'kind' in ('birthday', 'newyear') then p_theme ->> 'kind' else 'christmas' end;
  v_first snowglobe.globes; v_hash text; v_id uuid; v_fail integer; v_slot integer;
begin
  if not snowglobe.is_valid_nickname(v_nickname) then raise exception 'invalid_nickname'; end if;
  if v_title = '' then v_title := v_nickname; end if;
  if char_length(v_title) > 30 then raise exception 'invalid_title'; end if;
  if char_length(v_password) < 4 or octet_length(v_password) > 72 then raise exception 'invalid_password_format'; end if;
  if octet_length(v_theme::text) > 2000 then raise exception 'invalid_theme'; end if;

  select * into v_first from snowglobe.globes g where g.nickname = v_nickname order by g.created_at limit 1 for update;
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
    if (select count(*) from snowglobe.globes g where g.nickname = v_nickname) >= 20 then
      return jsonb_build_object('ok', false, 'reason', 'too_many_globes');
    end if;
    update snowglobe.globes g set failed_attempts = 0, locked_until = null where g.nickname = v_nickname;
    v_hash := v_first.password_hash;
  else
    v_hash := extensions.crypt(v_password, extensions.gen_salt('bf', 10));
  end if;

  select coalesce(max(g.slot), 0) + 1 into v_slot from snowglobe.globes g where g.nickname = v_nickname and g.kind = v_kind;

  begin
    insert into snowglobe.globes (nickname, kind, slot, title, theme, password_hash) values (v_nickname, v_kind, v_slot, v_title, v_theme, v_hash) returning id into v_id;
  exception when unique_violation then
    return jsonb_build_object('ok', false, 'reason', 'nickname_taken');
  end;
  return jsonb_build_object('ok', true, 'nickname', v_nickname, 'kind', v_kind, 'slot', v_slot, 'owner_token', snowglobe.new_owner_token(v_id));
end;
$$;

create or replace function snowglobe.open_account(p_nickname text, p_password text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_nickname text := lower(btrim(coalesce(p_nickname, '')));
  v_first snowglobe.globes; v_locked timestamptz; v_fail integer;
begin
  select * into v_first from snowglobe.globes g where g.nickname = v_nickname order by g.created_at limit 1 for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'globe_not_found'); end if;
  select max(g.locked_until) into v_locked from snowglobe.globes g where g.nickname = v_nickname;
  if v_locked is not null and v_locked > now() then
    return jsonb_build_object('ok', false, 'reason', 'locked', 'retry_after_seconds', ceil(extract(epoch from v_locked - now()))::integer);
  end if;
  if v_first.password_hash = extensions.crypt(coalesce(p_password, ''), v_first.password_hash) then
    update snowglobe.globes g set failed_attempts = 0, locked_until = null where g.nickname = v_nickname;
    return jsonb_build_object('ok', true, 'nickname', v_nickname, 'globes', (
      select jsonb_agg(jsonb_build_object('kind', g.kind, 'slot', g.slot, 'title', g.title, 'theme', g.theme,
        'ornament_count', (select count(*) from snowglobe.ornaments o where o.globe_id = g.id),
        'owner_token', snowglobe.new_owner_token(g.id)) order by array_position(array['christmas', 'birthday', 'newyear'], g.kind), g.slot)
      from snowglobe.globes g where g.nickname = v_nickname));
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

drop function snowglobe.add_ornament(text, text, text, text, text, jsonb, text);
create function snowglobe.add_ornament(p_nickname text, p_sender_name text, p_message text, p_shape text default 'ball', p_color text default '#e5484d', p_position jsonb default null, p_kind text default null, p_slot integer default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_globe_id uuid := snowglobe.find_globe_id(p_nickname, p_kind, p_slot);
  v_sender text := btrim(coalesce(p_sender_name, '')); v_message text := btrim(coalesce(p_message, ''));
  v_shape text := btrim(coalesce(p_shape, 'ball')); v_color text := coalesce(p_color, '#e5484d'); v_row snowglobe.ornaments;
begin
  if v_globe_id is null then raise exception 'globe_not_found'; end if;
  if char_length(v_sender) not between 1 and 20 then raise exception 'invalid_sender_name'; end if;
  if char_length(v_message) not between 1 and 200 then raise exception 'invalid_message'; end if;
  if char_length(v_shape) not between 1 and 30 then raise exception 'invalid_shape'; end if;
  if v_color !~ '^#[0-9a-fA-F]{6}$' then raise exception 'invalid_color'; end if;
  if p_position is not null and octet_length(p_position::text) > 200 then raise exception 'invalid_position'; end if;
  if (select count(*) from snowglobe.ornaments o where o.globe_id = v_globe_id) >= 39 then raise exception 'globe_full'; end if;
  if (select count(*) from snowglobe.ornaments o where o.globe_id = v_globe_id and o.created_at > now() - interval '1 minute') >= 10 then raise exception 'too_many_requests'; end if;
  insert into snowglobe.ornaments (globe_id, sender_name, message, shape, color, position) values (v_globe_id, v_sender, v_message, v_shape, v_color, p_position) returning * into v_row;
  return jsonb_build_object('id', v_row.id, 'sender_name', v_row.sender_name, 'shape', v_row.shape, 'color', v_row.color, 'position', v_row.position, 'created_at', v_row.created_at);
end;
$$;

drop function snowglobe.get_messages(text, text, text);
create function snowglobe.get_messages(p_nickname text, p_owner_token text, p_kind text default null, p_slot integer default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_globe_id uuid := snowglobe.owner_globe_id(p_nickname, p_owner_token);
begin
  -- 같은 ID 의 다른 스노우볼 토큰으로는 이 스노우볼의 메시지를 읽지 않습니다
  if (p_kind is not null or p_slot is not null) and not exists (
    select 1 from snowglobe.globes g where g.id = v_globe_id and (p_kind is null or g.kind = p_kind) and (p_slot is null or g.slot = p_slot)
  ) then
    raise exception 'invalid_owner_token';
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'sender_name', o.sender_name, 'message', o.message, 'shape', o.shape, 'color', o.color, 'position', o.position, 'created_at', o.created_at) order by o.created_at)
    from snowglobe.ornaments o where o.globe_id = v_globe_id), '[]'::jsonb);
end;
$$;

revoke all on function snowglobe.get_globe(text, text, integer) from public;
revoke all on function snowglobe.add_ornament(text, text, text, text, text, jsonb, text, integer) from public;
revoke all on function snowglobe.get_messages(text, text, text, integer) from public;
grant execute on function snowglobe.get_globe(text, text, integer) to anon, authenticated, service_role;
grant execute on function snowglobe.add_ornament(text, text, text, text, text, jsonb, text, integer) to anon, authenticated, service_role;
grant execute on function snowglobe.get_messages(text, text, text, integer) to anon, authenticated, service_role;
