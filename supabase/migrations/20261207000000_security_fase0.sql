-- Correcciones de seguridad (Fase 0 del análisis de vulnerabilidades).
--
-- V1. Una invitación podía "reclamar" un miembro sin cuenta de OTRO grupo: ni la política
--     de alta ni accept_invite comprobaban que member_id fuera del grupo de la invitación.
--     Quien conociera el id de un invitado (p. ej. un ex-miembro) entraba al grupo ajeno.
-- V3. Las validaciones de pertenencia (FOREIGN_MEMBER) corrían con el rol del usuario y,
--     por RLS, no veían los miembros de grupos ajenos: el control siempre pasaba. Se podía
--     cargar a alguien de otro grupo en un gasto o pago y, por ejemplo, impedirle salir
--     de su propio grupo (aparecía con "saldo pendiente").
-- V2. La app aceptaba la invitación apenas se abría el link. Ahora primero la muestra
--     (preview_invite) y espera que la persona confirme.

-- ─────────────── V1: el miembro reclamado tiene que ser del grupo de la invitación ───────────────
drop policy invites_insert on group_invites;
create policy invites_insert on group_invites for insert with check (
  is_group_member(group_id) and created_by = (select auth.uid())
  and exists (select 1 from groups g where g.id = group_id and g.kind <> 'personal')
  and (
    member_id is null or exists (
      select 1 from group_members m
      where m.id = member_id and m.group_id = group_invites.group_id
        and m.user_id is null and m.left_at is null
    )
  )
);

create or replace function accept_invite(p_token text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  inv group_invites%rowtype;
  existing group_members%rowtype;
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  select * into inv from group_invites where token = p_token and expires_at > now();
  if not found then raise exception 'INVITE_INVALID'; end if;
  if exists (select 1 from groups where id = inv.group_id and deleted_at is not null) then
    raise exception 'INVITE_INVALID';
  end if;

  select * into existing from group_members where group_id = inv.group_id and user_id = v_uid;
  if found then
    if existing.left_at is not null then
      update group_members set left_at = null where id = existing.id;
    end if;
    return inv.group_id;
  end if;

  if inv.member_id is not null then
    -- Defensa en profundidad: además de la política, se exige el mismo grupo acá.
    update group_members set user_id = v_uid
      where id = inv.member_id and group_id = inv.group_id and user_id is null;
    if not found then raise exception 'INVITE_ALREADY_CLAIMED'; end if;
    delete from group_invites where token = p_token;
  else
    insert into group_members (group_id, user_id, display_name)
      select inv.group_id, v_uid, display_name from profiles where id = v_uid;
  end if;
  return inv.group_id;
end $$;

-- ─────────────── V3: las validaciones ven todos los miembros ───────────────
-- Solo leen y, si algo no cierra, lanzan un error: no devuelven datos de otros grupos.
alter function assert_expense_consistent(uuid) security definer;
alter function check_settlement() security definer;

-- ─────────────── V2: ver la invitación antes de aceptarla ───────────────
-- Devuelve lo mínimo para decidir: nombre del grupo, quién invita, cuántos son, si ya
-- soy miembro y, si la invitación reclama a un invitado, su nombre. Quien tiene el token
-- ya puede entrar al grupo, así que esto no expone nada que el token no habilite.
create function preview_invite(p_token text)
returns table (group_name text, inviter_name text, member_count integer,
               already_member boolean, claim_name text)
language plpgsql stable security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  inv group_invites%rowtype;
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  select i.* into inv from group_invites i join groups g on g.id = i.group_id
    where i.token = p_token and i.expires_at > now() and g.deleted_at is null;
  if not found then raise exception 'INVITE_INVALID'; end if;

  return query
    select g.name::text,
           p.display_name::text,
           (select count(*)::integer from group_members m where m.group_id = g.id and m.left_at is null),
           exists (select 1 from group_members m where m.group_id = g.id and m.user_id = v_uid and m.left_at is null),
           (select m.display_name::text from group_members m
             where m.id = inv.member_id and m.group_id = g.id and m.user_id is null)
    from groups g
    join profiles p on p.id = inv.created_by
    where g.id = inv.group_id;
end $$;

revoke execute on all functions in schema public from public, anon;
grant execute on function preview_invite(text) to authenticated;
