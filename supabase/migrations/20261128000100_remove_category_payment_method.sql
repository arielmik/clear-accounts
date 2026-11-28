-- Quitar una categoría o un medio de pago propio.
--
-- Si nunca se usó, se ELIMINA. Si ya está en gastos (o, para categorías, tiene
-- subcategorías), se ARCHIVA: borrarlo dejaría esos gastos sin categoría / sin medio
-- de pago y cambiaría el historial de "Mis gastos".
-- La decisión se toma acá (y no en la app) para contar todos los gastos, también los
-- de grupos que la app no tenga cargados.
-- Devuelve {"result": "deleted"} o {"result": "archived", "expenses": n, "children": n}.

create function remove_category(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_expenses integer;
  v_children integer;
begin
  if not exists (select 1 from categories where id = p_id and owner_id = auth.uid()) then
    raise exception 'NOT_FOUND';
  end if;

  -- Gastos (activos) con esa categoría, o que yo recategoricé a ella.
  select count(*) into v_expenses from (
    select e.id from expenses e where e.category_id = p_id and e.deleted_at is null
    union
    select o.expense_id from share_category_overrides o
      join expenses e on e.id = o.expense_id and e.deleted_at is null
      where o.category_id = p_id
  ) used;
  select count(*) into v_children from categories where parent_id = p_id;

  if v_expenses = 0 and v_children = 0 then
    delete from categories where id = p_id;
    return jsonb_build_object('result', 'deleted');
  end if;

  update categories set archived_at = coalesce(archived_at, now()) where id = p_id;
  return jsonb_build_object('result', 'archived', 'expenses', v_expenses, 'children', v_children);
end $$;

create function remove_payment_method(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_expenses integer;
begin
  if not exists (select 1 from payment_methods where id = p_id and owner_id = auth.uid()) then
    raise exception 'NOT_FOUND';
  end if;

  select count(*) into v_expenses
  from expense_payment_methods epm
  join expenses e on e.id = epm.expense_id and e.deleted_at is null
  where epm.payment_method_id = p_id;

  if v_expenses = 0 then
    delete from payment_methods where id = p_id;
    return jsonb_build_object('result', 'deleted');
  end if;

  update payment_methods set archived_at = coalesce(archived_at, now()) where id = p_id;
  return jsonb_build_object('result', 'archived', 'expenses', v_expenses, 'children', 0);
end $$;

revoke execute on function remove_category(uuid), remove_payment_method(uuid) from public, anon;
grant execute on function remove_category(uuid), remove_payment_method(uuid) to authenticated;
