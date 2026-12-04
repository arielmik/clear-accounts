-- Varias monedas.
-- Cada gasto y cada pago ya guardaban su propia moneda y los saldos se calculaban por moneda.
-- Lo que faltaba: aceptar cualquier moneda (no solo una lista fija en la app), poder cambiar
-- la moneda del perfil y la de un grupo, y que la cuenta nueva arranque con la moneda del país.

-- ─────────────── 1. Códigos ISO 4217: tres letras mayúsculas ───────────────
-- La lista completa vive en la app (con nombres y decimales). Acá solo se valida la forma,
-- para no tener que migrar la base cada vez que aparece o cambia una moneda.
alter table profiles    add constraint profiles_currency_iso    check (default_currency ~ '^[A-Z]{3}$');
alter table groups      add constraint groups_currency_iso      check (currency ~ '^[A-Z]{3}$');
alter table expenses    add constraint expenses_currency_iso    check (currency ~ '^[A-Z]{3}$');
alter table settlements add constraint settlements_currency_iso check (currency ~ '^[A-Z]{3}$');

-- ─────────────── 2. Cuenta nueva: la moneda que propone la app ───────────────
-- La app manda la moneda del dispositivo en los metadatos del alta. Si no viene o no es
-- válida, ARS como hasta ahora. El grupo Personal usa la misma moneda que el perfil.
create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_name text := coalesce(nullif(new.raw_user_meta_data ->> 'display_name', ''), split_part(new.email, '@', 1), 'Yo');
  v_currency text := upper(coalesce(new.raw_user_meta_data ->> 'default_currency', ''));
  v_group uuid;
begin
  if v_currency !~ '^[A-Z]{3}$' then v_currency := 'ARS'; end if;
  insert into profiles (id, display_name, default_currency) values (new.id, v_name, v_currency);
  insert into groups (name, kind, currency, simplify_debts, created_by)
    values ('Personal', 'personal', v_currency, false, new.id) returning id into v_group;
  insert into group_members (group_id, user_id, display_name, role)
    values (v_group, new.id, v_name, 'owner');
  return new;
end $$;

-- ─────────────── 3. Moneda del perfil ───────────────
-- Es la que se propone al crear un grupo y la del grupo Personal (van juntas).
-- Solo cambia la moneda propuesta para lo que se cargue después: nada se convierte.
create function set_my_currency(p_currency text) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if p_currency is null or p_currency !~ '^[A-Z]{3}$' then raise exception 'INVALID_CURRENCY'; end if;
  update profiles set default_currency = p_currency where id = v_uid;
  update groups set currency = p_currency where created_by = v_uid and kind = 'personal';
end $$;

-- ─────────────── 4. Moneda de un grupo ───────────────
-- Cualquier miembro la puede cambiar (igual que el color): es la que se propone para los
-- gastos nuevos. Los gastos y pagos ya cargados conservan la suya.
-- El grupo Personal sigue al perfil: se cambia con set_my_currency.
create function set_group_currency(p_group_id uuid, p_currency text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_group_member(p_group_id) then raise exception 'NOT_A_MEMBER'; end if;
  if p_currency is null or p_currency !~ '^[A-Z]{3}$' then raise exception 'INVALID_CURRENCY'; end if;
  if exists (select 1 from groups where id = p_group_id and kind = 'personal') then
    raise exception 'PERSONAL_GROUP_FOLLOWS_PROFILE';
  end if;
  update groups set currency = p_currency where id = p_group_id;
end $$;

revoke execute on all functions in schema public from public, anon;
grant execute on function set_my_currency(text), set_group_currency(uuid, text) to authenticated;
