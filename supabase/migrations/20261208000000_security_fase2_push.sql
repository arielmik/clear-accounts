-- Seguridad, Fase 2: tokens de push (V10).
--
-- register_push_token le pasaba el token a quien lo registrara, sin más. Quien conociera el
-- token de otra persona podía quedárselo: la víctima dejaba de recibir los avisos de sus
-- grupos y su celular empezaba a recibir los del atacante, con nombres de grupo y
-- descripciones elegidos por él (spam o phishing en un celular ajeno).
--
-- Expo no permite probar que un token es de quien lo envía, y que un token cambie de dueño
-- es legítimo (otra persona entra en el mismo celular). Por eso se limita el daño:
--   * Solo se aceptan tokens de Expo bien formados.
--   * Quitarle un token a otro usuario se puede hacer pocas veces por día: alcanza para
--     compartir un celular, no para secuestrar tokens en masa con una lista filtrada.
--   * Cada usuario tiene como máximo 10 dispositivos; al pasarse, se borran los más viejos.
--   * La app vuelve a registrar el token cada vez que se abre, así que un secuestro se
--     revierte solo en cuanto la víctima usa la app.

create table push_token_takeovers (
  user_id   uuid not null references profiles (id) on delete cascade,
  taken_at  timestamptz not null default now()
);
create index push_token_takeovers_by_user on push_token_takeovers (user_id, taken_at);
alter table push_token_takeovers enable row level security;
revoke all on push_token_takeovers from public, anon, authenticated;

create or replace function register_push_token(p_token text, p_platform text) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_owner uuid;
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if p_token is null or p_token !~ '^Expo(nent)?PushToken\[[A-Za-z0-9_-]{1,100}\]$' then
    raise exception 'INVALID_PUSH_TOKEN' using errcode = 'check_violation';
  end if;

  select user_id into v_owner from push_tokens where token = p_token for update;
  if found and v_owner <> v_uid then
    delete from push_token_takeovers where taken_at < now() - interval '1 day';
    if (select count(*) from push_token_takeovers
        where user_id = v_uid and taken_at > now() - interval '1 day') >= 3 then
      raise exception 'PUSH_TOKEN_RATE_LIMIT' using errcode = 'check_violation';
    end if;
    insert into push_token_takeovers (user_id) values (v_uid);
  end if;

  insert into push_tokens (token, user_id, platform)
  values (p_token, v_uid, p_platform)
  on conflict (token) do update set user_id = excluded.user_id, platform = excluded.platform, updated_at = now();

  delete from push_tokens
  where user_id = v_uid and token in (
    select token from push_tokens where user_id = v_uid
    order by updated_at desc, token offset 10
  );
end $$;

revoke execute on all functions in schema public from public, anon;
grant execute on function register_push_token(text, text) to authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant select, insert, delete on push_token_takeovers to service_role;
  end if;
end $$;
