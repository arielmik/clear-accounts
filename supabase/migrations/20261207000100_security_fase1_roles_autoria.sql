-- Seguridad, Fase 1: roles en los grupos (V5), autoría confiable (V6) y vencimiento de
-- invitaciones (V9).
--
-- V5. Modelo de roles en grupos compartidos:
--     * Solo el dueño (owner) elimina el grupo y da de baja a miembros CON cuenta.
--     * Cualquier miembro puede salirse por su cuenta (con su saldo en cero) y seguir
--       agregando o quitando invitados SIN cuenta.
--     * Nadie da de baja al dueño. Si el dueño se va, la propiedad pasa al miembro con
--       cuenta más antiguo; si no queda ninguno, tiene que eliminar el grupo.
--     * La tabla groups ya no se modifica directo desde la API (la app no lo hacía):
--       todo cambio pasa por RPCs que validan. Antes el dueño podía, con un UPDATE,
--       marcar el grupo como eliminado sin validar saldos o cambiar created_by.
-- V6. created_by lo fija el servidor (auth.uid()) en gastos, pagos e invitaciones, y no
--     cambia al editar. Antes cualquiera podía cargar un pago "a nombre de" otra persona.
--     Tampoco se puede mover un gasto o un pago a otro grupo.
-- V9. Las invitaciones vencen como máximo a los 14 días, lo pida quien lo pida.

-- ─────────────── V5: la tabla groups solo cambia por RPC ───────────────
revoke update on groups from authenticated;

-- ─────────────── V5: solo el dueño elimina el grupo ───────────────
create or replace function delete_group(p_group_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_kind group_kind;
begin
  if not is_group_member(p_group_id) then raise exception 'NOT_A_MEMBER'; end if;
  select kind into v_kind from groups where id = p_group_id and deleted_at is null;
  if not found then raise exception 'GROUP_DELETED'; end if;
  if v_kind = 'personal' then raise exception 'CANNOT_DELETE_PERSONAL'; end if;
  if not is_group_owner(p_group_id) then raise exception 'NOT_OWNER'; end if;
  if group_has_pending_balance(p_group_id) then
    raise exception 'GROUP_NOT_SETTLED: hay saldos pendientes en el grupo' using errcode = 'check_violation';
  end if;
  update groups set deleted_at = now() where id = p_group_id;
end $$;

-- ─────────────── V5: quién da de baja a quién ───────────────
create or replace function guard_member_update() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_kind group_kind;
  v_uid uuid := auth.uid();
  v_heir uuid;
begin
  select kind into v_kind from groups where id = old.group_id;

  -- El nombre de un usuario registrado sale de su perfil: solo lo cambia él.
  if new.display_name is distinct from old.display_name
     and old.user_id is not null and old.user_id is distinct from v_uid then
    raise exception 'CANNOT_RENAME_REGISTERED: el nombre lo cambia cada usuario desde su perfil'
      using errcode = 'check_violation';
  end if;

  -- Baja de un miembro.
  if old.left_at is null and new.left_at is not null then
    if v_kind = 'personal' then
      raise exception 'CANNOT_LEAVE_PERSONAL' using errcode = 'check_violation';
    end if;

    -- Sin sesión (migraciones, service_role) no se aplican las reglas de roles.
    if v_uid is not null and old.user_id is not null and old.user_id <> v_uid then
      -- Dar de baja a otra persona con cuenta: solo el dueño, y nunca a otro dueño.
      if old.role = 'owner' then
        raise exception 'CANNOT_REMOVE_OWNER' using errcode = 'check_violation';
      end if;
      if not is_group_owner(old.group_id) then
        raise exception 'NOT_OWNER: solo el dueño del grupo puede quitar a un miembro con cuenta'
          using errcode = 'check_violation';
      end if;
    end if;

    if exists (
      select 1 from (
        select e.currency, p.amount_minor as delta
          from expense_payers p join expenses e on e.id = p.expense_id
          where p.member_id = old.id and e.deleted_at is null
        union all
        select e.currency, -s.amount_minor
          from expense_shares s join expenses e on e.id = s.expense_id
          where s.member_id = old.id and e.deleted_at is null
        union all
        select currency, amount_minor from settlements where from_member_id = old.id and deleted_at is null
        union all
        select currency, -amount_minor from settlements where to_member_id = old.id and deleted_at is null
      ) t
      group by currency
      having sum(delta) <> 0
    ) then
      raise exception 'MEMBER_HAS_BALANCE: el miembro tiene cuentas pendientes en este grupo'
        using errcode = 'check_violation';
    end if;

    -- Se va el dueño: la propiedad pasa al miembro con cuenta más antiguo.
    if old.role = 'owner' then
      select id into v_heir from group_members
        where group_id = old.group_id and id <> old.id and user_id is not null and left_at is null
        order by joined_at, id
        limit 1;
      if v_heir is null then
        raise exception 'LAST_REGISTERED_MEMBER: sos el único con cuenta en el grupo; eliminalo en lugar de salir'
          using errcode = 'check_violation';
      end if;
      update group_members set role = 'owner' where id = v_heir;
      new.role := 'member';
    end if;
  end if;

  -- Reincorporar a un usuario registrado: solo él mismo (vía invitación).
  if old.left_at is not null and new.left_at is null
     and old.user_id is not null and old.user_id is distinct from v_uid then
    raise exception 'CANNOT_REJOIN_OTHER' using errcode = 'check_violation';
  end if;

  return new;
end $$;

-- ─────────────── V6 + V9: autoría y vencimiento los fija el servidor ───────────────
create function enforce_authorship() returns trigger
language plpgsql set search_path = public as $$
declare
  v_uid uuid := auth.uid();
begin
  if tg_op = 'INSERT' then
    -- Sin sesión (migraciones, service_role, tests) se respeta lo que venga.
    if v_uid is not null then
      new.created_by := v_uid;
    end if;
    if tg_table_name = 'group_invites' then
      new.expires_at := least(coalesce(new.expires_at, now() + interval '14 days'), now() + interval '14 days');
    end if;
  else
    new.created_by := old.created_by;
    if new.group_id is distinct from old.group_id then
      raise exception 'GROUP_IMMUTABLE: un gasto o pago no se puede mover a otro grupo' using errcode = 'check_violation';
    end if;
  end if;
  return new;
end $$;

create trigger expenses_authorship before insert or update on expenses
  for each row execute function enforce_authorship();
create trigger settlements_authorship before insert or update on settlements
  for each row execute function enforce_authorship();
create trigger group_invites_authorship before insert on group_invites
  for each row execute function enforce_authorship();

revoke execute on all functions in schema public from public, anon;
