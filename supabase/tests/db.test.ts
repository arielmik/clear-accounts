import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';

const here = new URL('.', import.meta.url).pathname;
const migrationsDir = join(here, '..', 'migrations');

const ANA = '00000000-0000-0000-0000-00000000000a';
const BETO = '00000000-0000-0000-0000-00000000000b';
const EVA = '00000000-0000-0000-0000-00000000000e'; // no pertenece al grupo

let db: PGlite;

/** Ejecuta `fn` como el usuario dado, con RLS activo, dentro de una transacción. */
async function as<T>(userId: string, fn: (tx: Pick<PGlite, 'query'>) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [userId]);
    await tx.query('set local role authenticated');
    return fn(tx);
  });
}

async function memberId(groupId: string, userId: string): Promise<string> {
  const r = await db.query<{ id: string }>('select id from group_members where group_id = $1 and user_id = $2', [groupId, userId]);
  return r.rows[0]!.id;
}

async function personalGroup(userId: string): Promise<string> {
  const r = await db.query<{ id: string }>(`select id from groups where created_by = $1 and kind = 'personal'`, [userId]);
  return r.rows[0]!.id;
}

let tripId: string;
let anaM: string;
let betoM: string;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(readFileSync(join(here, 'auth-stub.sql'), 'utf8'));
  for (const f of readdirSync(migrationsDir).sort()) {
    await db.exec(readFileSync(join(migrationsDir, f), 'utf8'));
  }
  // Sin grants manuales: los permisos tienen que venir de las migraciones.
  await db.query(
    `insert into auth.users (id, email, raw_user_meta_data) values
     ($1, 'ana@example.com', '{"display_name":"Ana"}'),
     ($2, 'beto@example.com', '{"display_name":"Beto"}'),
     ($3, 'eva@example.com', '{}')`,
    [ANA, BETO, EVA],
  );

  // Ana crea un grupo de viaje e invita a Beto.
  tripId = await as(ANA, async (tx) => {
    const r = await tx.query<{ id: string }>(`select create_group('Viaje', 'trip', 'ARS') as id`);
    return r.rows[0]!.id;
  });
  const token = await as(ANA, async (tx) => {
    const r = await tx.query<{ token: string }>(
      `insert into group_invites (group_id, created_by) values ($1, $2) returning token`,
      [tripId, ANA],
    );
    return r.rows[0]!.token;
  });
  await as(BETO, (tx) => tx.query('select accept_invite($1)', [token]));
  anaM = await memberId(tripId, ANA);
  betoM = await memberId(tripId, BETO);
});

describe('alta de usuario', () => {
  it('crea perfil y grupo personal', async () => {
    const r = await db.query<{ display_name: string }>('select display_name from profiles where id = $1', [EVA]);
    expect(r.rows[0]!.display_name).toBe('eva');
    expect(await personalGroup(EVA)).toBeTruthy();
  });
});

describe('save_expense', () => {
  it('guarda un gasto consistente', async () => {
    const id = await as(ANA, async (tx) => {
      const r = await tx.query<{ id: string }>('select save_expense($1) as id', [
        {
          group_id: tripId,
          description: 'Cena',
          amount_minor: 3000000,
          currency: 'ARS',
          split_type: 'equal',
          payers: [{ member_id: anaM, amount_minor: 3000000 }],
          shares: [
            { member_id: anaM, amount_minor: 1500000 },
            { member_id: betoM, amount_minor: 1500000 },
          ],
        },
      ]);
      return r.rows[0]!.id;
    });
    expect(id).toBeTruthy();
    const log = await db.query('select * from activity_log where entity_id = $1', [id]);
    expect(log.rows.length).toBe(1);
  });

  it('rechaza partes que no suman el total', async () => {
    await expect(
      as(ANA, (tx) =>
        tx.query('select save_expense($1)', [
          {
            group_id: tripId,
            description: 'Mal',
            amount_minor: 1000,
            currency: 'ARS',
            payers: [{ member_id: anaM, amount_minor: 1000 }],
            shares: [{ member_id: anaM, amount_minor: 900 }],
          },
        ]),
      ),
    ).rejects.toThrow(/SPLIT_MISMATCH/);
  });

  it('rechaza participantes de otro grupo', async () => {
    const anaPersonalM = await memberId(await personalGroup(ANA), ANA);
    await expect(
      as(ANA, (tx) =>
        tx.query('select save_expense($1)', [
          {
            group_id: tripId,
            description: 'Mezcla',
            amount_minor: 1000,
            currency: 'ARS',
            payers: [{ member_id: anaM, amount_minor: 1000 }],
            shares: [{ member_id: anaPersonalM, amount_minor: 1000 }],
          },
        ]),
      ),
    ).rejects.toThrow(/FOREIGN_MEMBER/);
  });

  it('un no-miembro no puede cargar gastos en el grupo', async () => {
    await expect(
      as(EVA, (tx) =>
        tx.query('select save_expense($1)', [
          {
            group_id: tripId,
            description: 'Intruso',
            amount_minor: 1000,
            currency: 'ARS',
            payers: [{ member_id: anaM, amount_minor: 1000 }],
            shares: [{ member_id: anaM, amount_minor: 1000 }],
          },
        ]),
      ),
    ).rejects.toThrow(/row-level security/);
  });
});

describe('registro personal y privacidad', () => {
  it('my_ledger incluye mi parte del grupo y mis gastos personales', async () => {
    const betoPersonal = await personalGroup(BETO);
    const betoPersonalM = await memberId(betoPersonal, BETO);
    await as(BETO, (tx) =>
      tx.query('select save_expense($1)', [
        {
          group_id: betoPersonal,
          description: 'Café',
          amount_minor: 350000,
          currency: 'ARS',
          payers: [{ member_id: betoPersonalM, amount_minor: 350000 }],
          shares: [{ member_id: betoPersonalM, amount_minor: 350000 }],
        },
      ]),
    );
    const rows = await as(BETO, async (tx) =>
      (await tx.query<{ description: string; consumed_minor: string; paid_minor: string; is_personal: boolean }>(
        'select description, consumed_minor, paid_minor, is_personal from my_ledger order by description',
      )).rows,
    );
    expect(rows.map((r) => [r.description, Number(r.consumed_minor), Number(r.paid_minor), r.is_personal])).toEqual([
      ['Café', 350000, 350000, true],
      ['Cena', 1500000, 0, false],
    ]);
  });

  it('Ana no ve los gastos personales de Beto', async () => {
    const rows = await as(ANA, async (tx) => (await tx.query(`select * from expenses where description = 'Café'`)).rows);
    expect(rows).toEqual([]);
  });

  it('la recategorización es privada', async () => {
    const cena = (await db.query<{ id: string }>(`select id from expenses where description = 'Cena'`)).rows[0]!.id;
    const travel = (await db.query<{ id: string }>(`select id from categories where system_key = 'travel'`)).rows[0]!.id;
    await as(BETO, (tx) =>
      tx.query('insert into share_category_overrides (user_id, expense_id, category_id) values ($1, $2, $3)', [BETO, cena, travel]),
    );
    const betoSees = await as(BETO, async (tx) =>
      (await tx.query<{ category_id: string }>('select category_id from my_ledger where expense_id = $1', [cena])).rows[0]!.category_id,
    );
    expect(betoSees).toBe(travel);
    const anaSees = await as(ANA, async (tx) => (await tx.query('select * from share_category_overrides')).rows);
    expect(anaSees).toEqual([]);
  });
});

describe('balances y liquidaciones', () => {
  it('group_balances refleja gastos y liquidaciones', async () => {
    await as(BETO, (tx) =>
      tx.query(
        `insert into settlements (group_id, from_member_id, to_member_id, amount_minor, currency, created_by)
         values ($1, $2, $3, 500000, 'ARS', $4)`,
        [tripId, betoM, anaM, BETO],
      ),
    );
    const rows = await as(ANA, async (tx) =>
      (await tx.query<{ member_id: string; balance_minor: string }>(
        'select member_id, balance_minor from group_balances where group_id = $1',
        [tripId],
      )).rows,
    );
    const byMember = Object.fromEntries(rows.map((r) => [r.member_id, Number(r.balance_minor)]));
    expect(byMember).toEqual({ [anaM]: 1000000, [betoM]: -1000000 });
  });
});

describe('edición de miembros', () => {
  it('no se puede dar de baja a alguien con saldo pendiente', async () => {
    await expect(
      as(ANA, (tx) => tx.query('update group_members set left_at = now() where id = $1', [betoM])),
    ).rejects.toThrow(/MEMBER_HAS_BALANCE/);
  });

  it('un invitado sin movimientos se puede renombrar y dar de baja', async () => {
    const caro = await as(ANA, async (tx) =>
      (await tx.query<{ id: string }>(
        `insert into group_members (group_id, display_name) values ($1, 'Caro') returning id`,
        [tripId],
      )).rows[0]!.id,
    );
    await as(ANA, (tx) => tx.query(`update group_members set display_name = 'Carolina' where id = $1`, [caro]));
    await as(ANA, (tx) => tx.query('update group_members set left_at = now() where id = $1', [caro]));
    const r = await db.query<{ display_name: string; left_at: string | null }>(
      'select display_name, left_at from group_members where id = $1',
      [caro],
    );
    expect(r.rows[0]!.display_name).toBe('Carolina');
    expect(r.rows[0]!.left_at).not.toBeNull();
  });

  it('nadie renombra a otro usuario registrado', async () => {
    await expect(
      as(ANA, (tx) => tx.query(`update group_members set display_name = 'Betito' where id = $1`, [betoM])),
    ).rejects.toThrow(/CANNOT_RENAME_REGISTERED/);
  });

  it('no se puede cambiar el rol ni el usuario de un miembro', async () => {
    await expect(
      as(BETO, (tx) => tx.query(`update group_members set role = 'owner' where id = $1`, [betoM])),
    ).rejects.toThrow(/permission denied/);
    await expect(
      as(BETO, (tx) => tx.query(`update group_members set user_id = $2 where id = $1`, [anaM, BETO])),
    ).rejects.toThrow(/permission denied/);
  });

  it('update_my_profile cambia el nombre en el perfil y en todos los grupos', async () => {
    await as(BETO, (tx) => tx.query(`select update_my_profile('Roberto')`));
    const names = await db.query<{ display_name: string }>(
      'select display_name from group_members where user_id = $1',
      [BETO],
    );
    expect(names.rows.every((r) => r.display_name === 'Roberto')).toBe(true);
    const p = await db.query<{ display_name: string }>('select display_name from profiles where id = $1', [BETO]);
    expect(p.rows[0]!.display_name).toBe('Roberto');
  });
});

describe('borrado de gastos y baja con saldo en cero', () => {
  it('un gasto borrado sale del registro personal y de los balances', async () => {
    const cena = (await db.query<{ id: string }>(`select id from expenses where description = 'Cena'`)).rows[0]!.id;
    await as(ANA, (tx) => tx.query('update expenses set deleted_at = now() where id = $1', [cena]));

    const ledger = await as(BETO, async (tx) => (await tx.query(`select * from my_ledger where expense_id = $1`, [cena])).rows);
    expect(ledger).toEqual([]);

    // Queda solo la liquidación de 5.000: Beto +5.000, Ana -5.000.
    const rows = await as(ANA, async (tx) =>
      (await tx.query<{ member_id: string; balance_minor: string }>(
        'select member_id, balance_minor from group_balances where group_id = $1',
        [tripId],
      )).rows,
    );
    expect(Object.fromEntries(rows.map((r) => [r.member_id, Number(r.balance_minor)]))).toEqual({
      [anaM]: -500000,
      [betoM]: 500000,
    });
  });

  it('con las cuentas saldadas, el miembro se puede dar de baja', async () => {
    await as(ANA, (tx) =>
      tx.query(
        `insert into settlements (group_id, from_member_id, to_member_id, amount_minor, currency, created_by)
         values ($1, $2, $3, 500000, 'ARS', $4)`,
        [tripId, anaM, betoM, ANA],
      ),
    );
    await as(ANA, (tx) => tx.query('update group_members set left_at = now() where id = $1', [betoM]));
    // Beto ya no ve el grupo.
    const visible = await as(BETO, async (tx) => (await tx.query('select id from groups where id = $1', [tripId])).rows);
    expect(visible).toEqual([]);
  });

  it('my_ledger expone created_at para ordenar', async () => {
    const cols = await as(BETO, async (tx) => (await tx.query('select created_at from my_ledger limit 1')).rows);
    expect(cols[0]).toHaveProperty('created_at');
  });
});

describe('imágenes', () => {
  const upload = (tx: Pick<PGlite, 'query'>, name: string) =>
    tx.query(`insert into storage.objects (bucket_id, name) values ('images', $1)`, [name]);

  it('ticket: lo asigna un miembro, lo ven solo los miembros y no toca el gasto ni el historial', async () => {
    const expenseId = await as(ANA, async (tx) => {
      const r = await tx.query<{ id: string }>('select save_expense($1) as id', [
        {
          group_id: tripId, description: 'Súper', amount_minor: 100000, currency: 'ARS', split_type: 'equal',
          payers: [{ member_id: anaM, amount_minor: 100000 }],
          shares: [{ member_id: anaM, amount_minor: 100000 }],
        },
      ]);
      return r.rows[0]!.id;
    });
    const logBefore = await db.query('select * from activity_log where entity_id = $1', [expenseId]);
    const first = `groups/${tripId}/ticket1.jpg`;
    const second = `groups/${tripId}/ticket2.jpg`;

    const old1 = await as(ANA, async (tx) => {
      await upload(tx, first);
      const r = await tx.query<{ old: string | null }>('select set_expense_receipt($1, $2) as old', [expenseId, first]);
      return r.rows[0]!.old;
    });
    expect(old1).toBeNull();
    const old2 = await as(ANA, async (tx) => {
      const r = await tx.query<{ old: string | null }>('select set_expense_receipt($1, $2) as old', [expenseId, second]);
      return r.rows[0]!.old;
    });
    expect(old2).toBe(first);

    const seen = await as(ANA, (tx) => tx.query<{ path: string }>('select path from expense_receipts where expense_id = $1', [expenseId]));
    expect(seen.rows[0]!.path).toBe(second);
    const hidden = await as(EVA, (tx) => tx.query('select path from expense_receipts where expense_id = $1', [expenseId]));
    expect(hidden.rows).toHaveLength(0);

    await expect(
      as(EVA, (tx) => tx.query('select set_expense_receipt($1, $2)', [expenseId, null])),
    ).rejects.toThrow(/NOT_A_MEMBER/);
    const other = await personalGroup(ANA);
    await expect(
      as(ANA, (tx) => tx.query('select set_expense_receipt($1, $2)', [expenseId, `groups/${other}/x.jpg`])),
    ).rejects.toThrow(/INVALID_IMAGE_PATH/);

    await as(ANA, (tx) => tx.query('select set_expense_receipt($1, null)', [expenseId]));
    const gone = await db.query('select * from expense_receipts where expense_id = $1', [expenseId]);
    expect(gone.rows).toHaveLength(0);
    const logAfter = await db.query('select * from activity_log where entity_id = $1', [expenseId]);
    expect(logAfter.rows.length).toBe(logBefore.rows.length);
  });

  it('un miembro sube y asigna la imagen del grupo', async () => {
    const path = `groups/${tripId}/foto.jpg`;
    await as(ANA, async (tx) => {
      await upload(tx, path);
      await tx.query('select set_group_image($1, $2)', [tripId, path]);
    });
    const r = await db.query<{ image_path: string }>('select image_path from groups where id = $1', [tripId]);
    expect(r.rows[0]!.image_path).toBe(path);
  });

  it('un no-miembro no puede subir ni asignar imágenes del grupo', async () => {
    await expect(as(EVA, (tx) => upload(tx, `groups/${tripId}/intruso.jpg`))).rejects.toThrow(/row-level security/);
    await expect(
      as(EVA, (tx) => tx.query('select set_group_image($1, $2)', [tripId, `groups/${tripId}/x.jpg`])),
    ).rejects.toThrow(/NOT_A_MEMBER/);
  });

  it('color del grupo: lo cambia un miembro, solo con valores de la paleta', async () => {
    await as(ANA, (tx) => tx.query('select set_group_color($1, $2)', [tripId, 'lilac']));
    const r = await db.query<{ color: string }>('select color from groups where id = $1', [tripId]);
    expect(r.rows[0]!.color).toBe('lilac');
    // El grupo personal también elige color (incluido el menta por defecto).
    const personal = await personalGroup(ANA);
    await as(ANA, (tx) => tx.query('select set_group_color($1, $2)', [personal, 'mint']));
    await as(ANA, (tx) => tx.query("select set_group_color($1, $2)", [tripId, "orange"]));
    await expect(
      as(ANA, (tx) => tx.query('select set_group_color($1, $2)', [tripId, '#ff0000'])),
    ).rejects.toThrow(/check constraint/);
    await expect(
      as(EVA, (tx) => tx.query('select set_group_color($1, $2)', [tripId, 'sun'])),
    ).rejects.toThrow(/NOT_A_MEMBER/);
  });

  it('la ruta de la imagen tiene que ser del mismo grupo', async () => {
    const other = await personalGroup(ANA);
    await expect(
      as(ANA, (tx) => tx.query('select set_group_image($1, $2)', [tripId, `groups/${other}/x.jpg`])),
    ).rejects.toThrow(/INVALID_IMAGE_PATH/);
  });

  it('avatar: solo el dueño lo sube; lo ve quien comparte grupo, no un extraño', async () => {
    const path = `users/${ANA}/avatar.jpg`;
    await as(ANA, async (tx) => {
      await upload(tx, path);
      await tx.query('select set_my_avatar($1)', [path]);
    });
    await expect(as(BETO, (tx) => upload(tx, `users/${ANA}/falso.jpg`))).rejects.toThrow(/row-level security/);
    await expect(as(BETO, (tx) => tx.query('select set_my_avatar($1)', [path]))).rejects.toThrow(/INVALID_IMAGE_PATH/);

    const seenBy = async (user: string) =>
      as(user, async (tx) => (await tx.query(`select name from storage.objects where name = $1`, [path])).rows.length);
    expect(await seenBy(ANA)).toBe(1);
    expect(await seenBy(EVA)).toBe(0);
  });

  it('las tablas clave están publicadas para tiempo real', async () => {
    const r = await db.query<{ tablename: string }>(
      `select tablename from pg_publication_tables where pubname = 'supabase_realtime' order by tablename`,
    );
    expect(r.rows.map((x) => x.tablename)).toEqual(['expenses', 'group_members', 'groups', 'profiles', 'settlements']);
  });
});

describe('corrección de fechas de pagos', () => {
  it('un pago de las 23 hs de Argentina queda con la fecha local', async () => {
    const id = (
      await db.query<{ id: string }>(
        `insert into settlements (group_id, from_member_id, to_member_id, amount_minor, currency, paid_at, created_by, created_at)
         values ($1, $2, $3, 100, 'ARS', '2026-11-23', $4, '2026-11-23T02:00:00Z') returning id`,
        [tripId, anaM, betoM, ANA],
      )
    ).rows[0]!.id;
    const dir = join(migrationsDir, '20261122000300_fix_payment_dates.sql');
    await db.exec(readFileSync(dir, 'utf8'));
    const r = await db.query<{ paid_at: string }>(`select paid_at::text from settlements where id = $1`, [id]);
    expect(r.rows[0]!.paid_at).toBe('2026-11-22');
  });
});

describe('endurecimiento', () => {
  it('sin sesión (anon) no se puede ejecutar ninguna función', async () => {
    await expect(
      db.transaction(async (tx) => {
        await tx.query('set local role anon');
        await tx.query('select is_group_member($1)', [tripId]);
      }),
    ).rejects.toThrow(/permission denied/);
  });

  it('con sesión, las RPC de la app siguen funcionando', async () => {
    const id = await as(ANA, async (tx) =>
      (await tx.query<{ id: string }>(`select create_group('Post hardening', 'other', 'ARS') as id`)).rows[0]!.id,
    );
    expect(id).toBeTruthy();
    const cats = await as(ANA, async (tx) => (await tx.query('select count(*)::int as n from categories')).rows[0]);
    expect(cats).toEqual({ n: 33 });
  });
});

describe('categorías propias', () => {
  it('cada uno crea las suyas y no ve las de otros', async () => {
    const food = (await db.query<{ id: string }>(`select id from categories where system_key = 'food'`)).rows[0]!.id;
    const mine = await as(ANA, async (tx) =>
      (await tx.query<{ id: string }>(
        `insert into categories (owner_id, name, icon, parent_id) values ($1, 'Café de especialidad', '☕', $2) returning id`,
        [ANA, food],
      )).rows[0]!.id,
    );
    const seen = await as(BETO, async (tx) => (await tx.query('select id from categories where id = $1', [mine])).rows);
    expect(seen).toEqual([]);
    // Beto no puede colgar una categoría de la de Ana.
    await expect(
      as(BETO, (tx) => tx.query(`insert into categories (owner_id, name, parent_id) values ($1, 'X', $2)`, [BETO, mine])),
    ).rejects.toThrow(/row-level security/);
    // Ni crear categorías a nombre de otro.
    await expect(
      as(BETO, (tx) => tx.query(`insert into categories (owner_id, name) values ($1, 'X')`, [ANA])),
    ).rejects.toThrow(/row-level security/);
  });

  it('no se puede recategorizar con una categoría ajena', async () => {
    const anaCat = (await db.query<{ id: string }>(`select id from categories where owner_id = $1 limit 1`, [ANA])).rows[0]!.id;
    const exp = (await db.query<{ id: string }>(`select id from expenses where description = 'Café'`)).rows[0]!.id;
    await expect(
      as(BETO, (tx) =>
        tx.query('insert into share_category_overrides (user_id, expense_id, category_id) values ($1, $2, $3)', [BETO, exp, anaCat]),
      ),
    ).rejects.toThrow(/row-level security/);
  });
});

describe('eliminar grupo', () => {
  let groupId: string;
  let a: string;
  let e: string;

  beforeAll(async () => {
    groupId = await as(ANA, async (tx) =>
      (await tx.query<{ id: string }>(`select create_group('Para borrar', 'other', 'ARS') as id`)).rows[0]!.id,
    );
    a = await memberId(groupId, ANA);
    e = (
      await as(ANA, async (tx) =>
        (await tx.query<{ id: string }>(`insert into group_members (group_id, display_name) values ($1, 'Invitada') returning id`, [groupId])).rows[0]!.id,
      )
    );
    await as(ANA, (tx) =>
      tx.query('select save_expense($1)', [
        {
          group_id: groupId, description: 'Regalo', amount_minor: 1000, currency: 'ARS',
          payers: [{ member_id: a, amount_minor: 1000 }],
          shares: [{ member_id: a, amount_minor: 500 }, { member_id: e, amount_minor: 500 }],
        },
      ]),
    );
  });

  it('con saldos pendientes no se puede eliminar', async () => {
    await expect(as(ANA, (tx) => tx.query('select delete_group($1)', [groupId]))).rejects.toThrow(/GROUP_NOT_SETTLED/);
  });

  it('un no-miembro no puede eliminarlo', async () => {
    await expect(as(EVA, (tx) => tx.query('select delete_group($1)', [groupId]))).rejects.toThrow(/NOT_A_MEMBER/);
  });

  it('saldado, se elimina; sus gastos siguen en el registro personal y no se cargan nuevos', async () => {
    await as(ANA, (tx) =>
      tx.query(
        `insert into settlements (group_id, from_member_id, to_member_id, amount_minor, currency, created_by) values ($1, $2, $3, 500, 'ARS', $4)`,
        [groupId, e, a, ANA],
      ),
    );
    await as(ANA, (tx) => tx.query('select delete_group($1)', [groupId]));
    const deleted = await db.query<{ deleted_at: string | null }>('select deleted_at from groups where id = $1', [groupId]);
    expect(deleted.rows[0]!.deleted_at).not.toBeNull();

    const ledger = await as(ANA, async (tx) =>
      (await tx.query(`select description from my_ledger where group_id = $1`, [groupId])).rows,
    );
    expect(ledger).toEqual([{ description: 'Regalo' }]);

    await expect(
      as(ANA, (tx) =>
        tx.query('select save_expense($1)', [
          {
            group_id: groupId, description: 'Tarde', amount_minor: 100, currency: 'ARS',
            payers: [{ member_id: a, amount_minor: 100 }], shares: [{ member_id: a, amount_minor: 100 }],
          },
        ]),
      ),
    ).rejects.toThrow(/GROUP_DELETED/);
  });

  it('el grupo personal no se puede eliminar', async () => {
    const personal = await personalGroup(ANA);
    await expect(as(ANA, (tx) => tx.query('select delete_group($1)', [personal]))).rejects.toThrow(/CANNOT_DELETE_PERSONAL/);
  });
});

describe('convención de seguridad', () => {
  it('ninguna función pública es ejecutable sin sesión (anon)', async () => {
    const r = await db.query<{ proname: string }>(
      `select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute')`,
    );
    expect(r.rows.map((x) => x.proname)).toEqual([]);
  });
});

describe('notificaciones push', () => {
  const ANA_TOKEN = 'ExponentPushToken[ana]';
  const BETO_TOKEN = 'ExponentPushToken[beto]';

  async function newExpense(userId: string, groupId: string, memberIdForAll: string): Promise<string> {
    return as(userId, async (tx) => {
      const r = await tx.query<{ id: string }>('select save_expense($1) as id', [
        {
          group_id: groupId,
          description: 'Nafta',
          amount_minor: 100000,
          currency: 'ARS',
          split_type: 'equal',
          payers: [{ member_id: memberIdForAll, amount_minor: 100000 }],
          shares: [{ member_id: memberIdForAll, amount_minor: 100000 }],
        },
      ]);
      return r.rows[0]!.id;
    });
  }

  let casaId: string;
  let anaCasa: string;

  beforeAll(async () => {
    casaId = await as(ANA, async (tx) => {
      const r = await tx.query<{ id: string }>(`select create_group('Casa', 'home', 'ARS') as id`);
      return r.rows[0]!.id;
    });
    const invite = await as(ANA, async (tx) => {
      const r = await tx.query<{ token: string }>(
        `insert into group_invites (group_id, created_by) values ($1, $2) returning token`,
        [casaId, ANA],
      );
      return r.rows[0]!.token;
    });
    await as(BETO, (tx) => tx.query('select accept_invite($1)', [invite]));
    anaCasa = await memberId(casaId, ANA);
    await as(ANA, (tx) => tx.query(`select register_push_token($1, 'android')`, [ANA_TOKEN]));
    await as(BETO, (tx) => tx.query(`select register_push_token($1, 'android')`, [BETO_TOKEN]));
  });

  it('avisa a los demás miembros, no al autor, y una sola vez', async () => {
    const id = await newExpense(ANA, casaId, anaCasa);
    const r = await db.query<{ token: string; actor_name: string; group_name: string }>(
      'select * from claim_expense_push($1, $2)',
      [id, ANA],
    );
    expect(r.rows.map((x) => x.token)).toEqual([BETO_TOKEN]);
    expect(r.rows[0]).toMatchObject({ actor_name: 'Ana', group_name: 'Casa' });
    const again = await db.query('select * from claim_expense_push($1, $2)', [id, ANA]);
    expect(again.rows).toEqual([]);
  });

  it('no avisa si quien lo pide no es el autor', async () => {
    const id = await newExpense(ANA, casaId, anaCasa);
    const r = await db.query('select * from claim_expense_push($1, $2)', [id, BETO]);
    expect(r.rows).toEqual([]);
  });

  it('los gastos personales no notifican', async () => {
    const personal = await personalGroup(ANA);
    const id = await newExpense(ANA, personal, await memberId(personal, ANA));
    const r = await db.query('select * from claim_expense_push($1, $2)', [id, ANA]);
    expect(r.rows).toEqual([]);
  });

  it('si otra persona entra en el mismo celular, el token pasa a ella', async () => {
    await as(EVA, (tx) => tx.query(`select register_push_token($1, 'android')`, [BETO_TOKEN]));
    const owner = await db.query<{ user_id: string }>('select user_id from push_tokens where token = $1', [BETO_TOKEN]);
    expect(owner.rows[0]!.user_id).toBe(EVA);
    // Beto no puede darlo de baja (ya no es suyo); Eva sí.
    await as(BETO, (tx) => tx.query('select unregister_push_token($1)', [BETO_TOKEN]));
    expect((await db.query('select 1 from push_tokens where token = $1', [BETO_TOKEN])).rows.length).toBe(1);
    await as(EVA, (tx) => tx.query('select unregister_push_token($1)', [BETO_TOKEN]));
    expect((await db.query('select 1 from push_tokens where token = $1', [BETO_TOKEN])).rows.length).toBe(0);
  });

  it('la Edge Function (service_role) reclama el aviso y la transacción confirma', async () => {
    await as(BETO, (tx) => tx.query(`select register_push_token($1, 'android')`, [BETO_TOKEN]));
    const id = await newExpense(ANA, casaId, anaCasa);
    // Como en producción: rol service_role y COMMIT real (los triggers diferidos de expenses corren al confirmar).
    const r = await db.transaction(async (tx) => {
      await tx.query('set local role service_role');
      return tx.query<{ token: string }>('select token from claim_expense_push($1, $2)', [id, ANA]);
    });
    expect(r.rows.map((x) => x.token)).toEqual([BETO_TOKEN]);
    // No deja una "edición" falsa en el historial del gasto.
    const log = await db.query(`select action from activity_log where entity_id = $1`, [id]);
    expect(log.rows).toEqual([{ action: 'insert' }]);
  });

  it('la app no puede leer tokens ni pedir los destinatarios', async () => {
    await expect(as(ANA, (tx) => tx.query('select * from push_tokens'))).rejects.toThrow(/permission denied/);
    await expect(
      as(ANA, (tx) => tx.query('select * from claim_expense_push($1, $2)', [tripId, ANA])),
    ).rejects.toThrow(/permission denied/);
  });
});

describe('medios de pago', () => {
  let groupId: string;
  let anaG: string;
  let betoG: string;

  beforeAll(async () => {
    groupId = await as(ANA, async (tx) =>
      (await tx.query<{ id: string }>(`select create_group('Medios de pago', 'other', 'ARS') as id`)).rows[0]!.id,
    );
    const token = await as(ANA, async (tx) =>
      (await tx.query<{ token: string }>(`insert into group_invites (group_id, created_by) values ($1, $2) returning token`, [groupId, ANA]))
        .rows[0]!.token,
    );
    await as(BETO, (tx) => tx.query('select accept_invite($1)', [token]));
    anaG = await memberId(groupId, ANA);
    betoG = await memberId(groupId, BETO);
  });

  const cenaCon = (pm: string | null | undefined, id?: string) => ({
    ...(id ? { id } : {}),
    group_id: groupId,
    description: 'Cena con medio de pago',
    amount_minor: 2000,
    currency: 'ARS',
    split_type: 'equal',
    payers: [{ member_id: anaG, amount_minor: 2000 }],
    shares: [
      { member_id: anaG, amount_minor: 1000 },
      { member_id: betoG, amount_minor: 1000 },
    ],
    ...(pm !== undefined ? { payment_method_id: pm } : {}),
  });
  const systemMethod = async (key: string) =>
    (await db.query<{ id: string }>('select id from payment_methods where system_key = $1', [key])).rows[0]!.id;
  const ledgerMethod = async (user: string, expenseId: string) =>
    as(user, async (tx) =>
      (await tx.query<{ payment_method_id: string | null }>('select payment_method_id from my_ledger where expense_id = $1', [expenseId]))
        .rows[0]!.payment_method_id,
    );

  it('es opcional, privado de quien lo carga y se ve en su registro personal', async () => {
    const credit = await systemMethod('credit');
    // Sin medio de pago: el gasto se guarda igual.
    const sin = await as(ANA, async (tx) => (await tx.query<{ id: string }>('select save_expense($1) as id', [cenaCon(undefined)])).rows[0]!.id);
    expect(await ledgerMethod(ANA, sin)).toBeNull();

    const id = await as(ANA, async (tx) => (await tx.query<{ id: string }>('select save_expense($1) as id', [cenaCon(credit)])).rows[0]!.id);
    expect(await ledgerMethod(ANA, id)).toBe(credit);
    // Beto comparte el gasto pero no ve con qué pagó Ana.
    expect(await ledgerMethod(BETO, id)).toBeNull();
    expect(await as(BETO, async (tx) => (await tx.query('select * from expense_payment_methods')).rows)).toEqual([]);

    // Editar sin mandar el campo no lo toca; con null, lo quita.
    await as(ANA, (tx) => tx.query('select save_expense($1)', [cenaCon(undefined, id)]));
    expect(await ledgerMethod(ANA, id)).toBe(credit);
    await as(ANA, (tx) => tx.query('select save_expense($1)', [cenaCon(null, id)]));
    expect(await ledgerMethod(ANA, id)).toBeNull();
  });

  it('cada uno crea los suyos, no ve los de otros y no puede usar uno ajeno', async () => {
    const mine = await as(ANA, async (tx) =>
      (await tx.query<{ id: string }>(`insert into payment_methods (owner_id, name, icon) values ($1, 'Visa del banco', '💳') returning id`, [ANA]))
        .rows[0]!.id,
    );
    expect(await as(BETO, async (tx) => (await tx.query('select id from payment_methods where id = $1', [mine])).rows)).toEqual([]);
    await expect(
      as(BETO, (tx) => tx.query(`insert into payment_methods (owner_id, name) values ($1, 'X')`, [ANA])),
    ).rejects.toThrow(/row-level security/);

    const id = await as(ANA, async (tx) => (await tx.query<{ id: string }>('select save_expense($1) as id', [cenaCon(mine)])).rows[0]!.id);
    expect(await ledgerMethod(ANA, id)).toBe(mine);
    // Beto no puede usar el medio de Ana en su parte (y el gasto no se guarda a medias).
    await expect(as(BETO, (tx) => tx.query('select save_expense($1)', [cenaCon(mine, id)]))).rejects.toThrow(/row-level security/);
  });
});

describe('quitar categorías y medios de pago propios', () => {
  const remove = (user: string, fn: string, id: string) =>
    as(user, async (tx) => (await tx.query<{ r: { result: string; expenses: number; children: number } }>(`select ${fn}($1) as r`, [id])).rows[0]!.r);
  const exists = async (table: string, id: string) =>
    (await db.query<{ archived_at: string | null }>(`select archived_at from ${table} where id = $1`, [id])).rows[0];
  const personalExpense = async (extra: Record<string, unknown>) => {
    const pg = await personalGroup(EVA);
    const m = await memberId(pg, EVA);
    return as(EVA, async (tx) =>
      (await tx.query<{ id: string }>('select save_expense($1) as id', [{
        group_id: pg, description: 'Algo', amount_minor: 100, currency: 'ARS',
        payers: [{ member_id: m, amount_minor: 100 }], shares: [{ member_id: m, amount_minor: 100 }], ...extra,
      }])).rows[0]!.id,
    );
  };
  const newOwn = (table: string, name: string, parent?: string) =>
    as(EVA, async (tx) =>
      (await tx.query<{ id: string }>(
        `insert into ${table} (owner_id, name${parent ? ', parent_id' : ''}) values ($1, $2${parent ? ', $3' : ''}) returning id`,
        parent ? [EVA, name, parent] : [EVA, name],
      )).rows[0]!.id,
    );

  it('sin uso se elimina; con gastos o subcategorías se archiva', async () => {
    const unused = await newOwn('categories', 'Sin uso');
    expect(await remove(EVA, 'remove_category', unused)).toEqual({ result: 'deleted' });
    expect(await exists('categories', unused)).toBeUndefined();

    const used = await newOwn('categories', 'Usada');
    await personalExpense({ category_id: used });
    expect(await remove(EVA, 'remove_category', used)).toEqual({ result: 'archived', expenses: 1, children: 0 });
    expect((await exists('categories', used))!.archived_at).not.toBeNull();

    const parent = await newOwn('categories', 'Madre');
    await newOwn('categories', 'Hija', parent);
    expect(await remove(EVA, 'remove_category', parent)).toEqual({ result: 'archived', expenses: 0, children: 1 });
  });

  it('medios de pago: igual, y un gasto eliminado no cuenta', async () => {
    const unused = await newOwn('payment_methods', 'Sin uso');
    expect(await remove(EVA, 'remove_payment_method', unused)).toEqual({ result: 'deleted' });

    const used = await newOwn('payment_methods', 'Usado');
    const exp = await personalExpense({ payment_method_id: used });
    expect(await remove(EVA, 'remove_payment_method', used)).toEqual({ result: 'archived', expenses: 1, children: 0 });
    await as(EVA, (tx) => tx.query('update expenses set deleted_at = now() where id = $1', [exp]));
    expect(await remove(EVA, 'remove_payment_method', used)).toEqual({ result: 'deleted' });
  });

  it('no se puede quitar lo de otro ni lo del sistema', async () => {
    const evas = await newOwn('payment_methods', 'De Eva');
    await expect(remove(ANA, 'remove_payment_method', evas)).rejects.toThrow(/NOT_FOUND/);
    const food = (await db.query<{ id: string }>(`select id from categories where system_key = 'food'`)).rows[0]!.id;
    await expect(remove(EVA, 'remove_category', food)).rejects.toThrow(/NOT_FOUND/);
  });
});

describe('varias monedas', () => {
  const FRAN = '00000000-0000-0000-0000-00000000000f';
  const GABI = '00000000-0000-0000-0000-000000000010';
  let groupId: string;
  let franM: string;
  let gabiM: string;

  const currencyOf = async (table: 'groups' | 'profiles', id: string) =>
    (await db.query<{ c: string }>(`select ${table === 'groups' ? 'currency' : 'default_currency'} as c from ${table} where id = $1`, [id])).rows[0]!.c;

  beforeAll(async () => {
    await db.query(
      `insert into auth.users (id, email, raw_user_meta_data) values
       ($1, 'fran@example.com', '{"display_name":"Fran","default_currency":"MXN"}'),
       ($2, 'gabi@example.com', '{"display_name":"Gabi","default_currency":"no-es-moneda"}')`,
      [FRAN, GABI],
    );
    groupId = await as(FRAN, async (tx) => (await tx.query<{ id: string }>(`select create_group('Casa', 'home', 'MXN') as id`)).rows[0]!.id);
    const token = await as(FRAN, async (tx) =>
      (await tx.query<{ token: string }>(`insert into group_invites (group_id, created_by) values ($1, $2) returning token`, [groupId, FRAN])).rows[0]!.token,
    );
    await as(GABI, (tx) => tx.query('select accept_invite($1)', [token]));
    franM = await memberId(groupId, FRAN);
    gabiM = await memberId(groupId, GABI);
  });

  it('la cuenta nueva arranca con la moneda que manda la app (o ARS si no es válida)', async () => {
    expect(await currencyOf('profiles', FRAN)).toBe('MXN');
    expect(await currencyOf('groups', await personalGroup(FRAN))).toBe('MXN');
    expect(await currencyOf('profiles', GABI)).toBe('ARS');
    expect(await currencyOf('groups', await personalGroup(GABI))).toBe('ARS');
  });

  it('cambiar la moneda del perfil cambia la del grupo Personal', async () => {
    await as(GABI, (tx) => tx.query(`select set_my_currency('PEN')`));
    expect(await currencyOf('profiles', GABI)).toBe('PEN');
    expect(await currencyOf('groups', await personalGroup(GABI))).toBe('PEN');
    await expect(as(GABI, (tx) => tx.query(`select set_my_currency('pen')`))).rejects.toThrow(/INVALID_CURRENCY/);
  });

  it('cualquier miembro cambia la moneda del grupo; un no-miembro y el grupo Personal, no', async () => {
    await as(GABI, (tx) => tx.query(`select set_group_currency($1, 'USD')`, [groupId]));
    expect(await currencyOf('groups', groupId)).toBe('USD');
    await expect(as(EVA, (tx) => tx.query(`select set_group_currency($1, 'EUR')`, [groupId]))).rejects.toThrow(/NOT_A_MEMBER/);
    const personal = await personalGroup(GABI);
    await expect(as(GABI, (tx) => tx.query(`select set_group_currency($1, 'EUR')`, [personal]))).rejects.toThrow(/PERSONAL_GROUP_FOLLOWS_PROFILE/);
    await expect(as(GABI, (tx) => tx.query(`select set_group_currency($1, 'usd')`, [groupId]))).rejects.toThrow(/INVALID_CURRENCY/);
  });

  it('cada gasto lleva su moneda y los saldos quedan separados por moneda', async () => {
    const expense = (currency: string, amount: number) =>
      as(FRAN, (tx) =>
        tx.query('select save_expense($1)', [
          {
            group_id: groupId,
            description: `Gasto en ${currency}`,
            amount_minor: amount,
            currency,
            split_type: 'equal',
            payers: [{ member_id: franM, amount_minor: amount }],
            shares: [
              { member_id: franM, amount_minor: amount / 2 },
              { member_id: gabiM, amount_minor: amount / 2 },
            ],
          },
        ]),
      );
    await expense('MXN', 10000);
    await expense('JPY', 4000);
    const r = await db.query<{ currency: string; balance_minor: string }>(
      `select currency, balance_minor from group_balances where group_id = $1 and member_id = $2 order by currency`,
      [groupId, gabiM],
    );
    expect(r.rows.map((x) => [x.currency, Number(x.balance_minor)])).toEqual([
      ['JPY', -2000],
      ['MXN', -5000],
    ]);
    await expect(expense('usd', 100)).rejects.toThrow(/expenses_currency_iso/);
  });
});

describe('seguridad: invitaciones y miembros de otros grupos', () => {
  // Eva no pertenece a "Fortaleza"; conoce el id de un invitado (como un ex-miembro).
  const EVA2 = '00000000-0000-0000-0000-0000000000e2';
  let fortId: string;
  let fortAnaM: string;
  let guestM: string;
  let evaGroup: string;
  let evaM: string;

  beforeAll(async () => {
    await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, 'eva2@example.com', '{"display_name":"Eva 2"}')`, [EVA2]);
    fortId = await as(ANA, async (tx) => (await tx.query<{ id: string }>(`select create_group('Fortaleza', 'home', 'ARS') as id`)).rows[0]!.id);
    fortAnaM = await memberId(fortId, ANA);
    guestM = await as(ANA, async (tx) =>
      (await tx.query<{ id: string }>(`insert into group_members (group_id, display_name) values ($1, 'Abuela') returning id`, [fortId])).rows[0]!.id,
    );
    evaGroup = await as(EVA, async (tx) => (await tx.query<{ id: string }>(`select create_group('Trampa', 'other', 'ARS') as id`)).rows[0]!.id);
    evaM = await memberId(evaGroup, EVA);
  });

  const visibleGroups = async (userId: string) =>
    (await as(userId, (tx) => tx.query<{ name: string }>('select name from groups order by name'))).rows.map((r) => r.name);

  it('no se puede crear una invitación que reclame a un miembro de otro grupo', async () => {
    await expect(
      as(EVA, (tx) =>
        tx.query(`insert into group_invites (group_id, created_by, member_id) values ($1, $2, $3)`, [evaGroup, EVA, guestM]),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it('aunque exista una invitación así, accept_invite no entrega el miembro ajeno', async () => {
    // Se fuerza la fila saltando RLS (como si viniera de datos viejos).
    const token = (
      await db.query<{ token: string }>(
        `insert into group_invites (group_id, created_by, member_id) values ($1, $2, $3) returning token`,
        [evaGroup, EVA, guestM],
      )
    ).rows[0]!.token;
    await expect(as(EVA2, (tx) => tx.query('select accept_invite($1)', [token]))).rejects.toThrow(/INVITE_ALREADY_CLAIMED/);
    expect(await visibleGroups(EVA2)).not.toContain('Fortaleza');
    const r = await db.query<{ user_id: string | null }>('select user_id from group_members where id = $1', [guestM]);
    expect(r.rows[0]!.user_id).toBeNull();
  });

  it('una invitación legítima sí reclama al invitado de su propio grupo', async () => {
    const token = await as(ANA, async (tx) =>
      (await tx.query<{ token: string }>(
        `insert into group_invites (group_id, created_by, member_id) values ($1, $2, $3) returning token`,
        [fortId, ANA, guestM],
      )).rows[0]!.token,
    );
    const preview = await as(EVA2, async (tx) => (await tx.query<{ group_name: string; inviter_name: string; member_count: number; already_member: boolean; claim_name: string }>('select * from preview_invite($1)', [token])).rows[0]!);
    expect(preview).toEqual({ group_name: 'Fortaleza', inviter_name: 'Ana', member_count: 2, already_member: false, claim_name: 'Abuela' });
    await as(EVA2, (tx) => tx.query('select accept_invite($1)', [token]));
    expect(await visibleGroups(EVA2)).toContain('Fortaleza');
  });

  it('preview_invite rechaza tokens inválidos y no se puede usar sin sesión', async () => {
    await expect(as(EVA, (tx) => tx.query(`select * from preview_invite('no-existe')`))).rejects.toThrow(/INVITE_INVALID/);
    await expect(
      db.transaction(async (tx) => {
        await tx.query('set local role anon');
        await tx.query(`select * from preview_invite('no-existe')`);
      }),
    ).rejects.toThrow(/permission denied/);
  });

  it('no se puede cargar en un gasto a un miembro de un grupo que no veo', async () => {
    await expect(
      as(EVA, (tx) =>
        tx.query('select save_expense($1)', [
          {
            group_id: evaGroup,
            description: 'Deuda falsa',
            amount_minor: 1000,
            currency: 'ARS',
            payers: [{ member_id: evaM, amount_minor: 1000 }],
            shares: [{ member_id: fortAnaM, amount_minor: 1000 }],
          },
        ]),
      ),
    ).rejects.toThrow(/FOREIGN_MEMBER/);
  });

  it('no se puede registrar un pago con un miembro de un grupo que no veo', async () => {
    await expect(
      as(EVA, (tx) =>
        tx.query(
          `insert into settlements (group_id, from_member_id, to_member_id, amount_minor, currency, created_by)
           values ($1, $2, $3, 500, 'ARS', $4)`,
          [evaGroup, fortAnaM, evaM, EVA],
        ),
      ),
    ).rejects.toThrow(/FOREIGN_MEMBER/);
  });
});

describe('seguridad: roles en los grupos y autoría', () => {
  // Gio es dueño de "Club"; Hugo e Ire son miembros con cuenta; "Tío" es un invitado sin cuenta.
  const GIO = '00000000-0000-0000-0000-000000000011';
  const HUGO = '00000000-0000-0000-0000-000000000012';
  const IRE = '00000000-0000-0000-0000-000000000013';
  let club: string;
  let gioM: string;
  let hugoM: string;
  let ireM: string;

  async function joinWithInvite(groupId: string, owner: string, userId: string) {
    const token = await as(owner, async (tx) =>
      (await tx.query<{ token: string }>(`insert into group_invites (group_id, created_by) values ($1, $2) returning token`, [groupId, owner])).rows[0]!.token,
    );
    await as(userId, (tx) => tx.query('select accept_invite($1)', [token]));
  }
  const role = async (id: string) => (await db.query<{ role: string }>('select role from group_members where id = $1', [id])).rows[0]!.role;
  const sees = async (userId: string, groupId: string) =>
    (await as(userId, (tx) => tx.query('select 1 from groups where id = $1', [groupId]))).rows.length > 0;

  beforeAll(async () => {
    await db.query(
      `insert into auth.users (id, email, raw_user_meta_data) values
       ($1, 'gio@example.com', '{"display_name":"Gio"}'),
       ($2, 'hugo@example.com', '{"display_name":"Hugo"}'),
       ($3, 'ire@example.com', '{"display_name":"Ire"}')`,
      [GIO, HUGO, IRE],
    );
    club = await as(GIO, async (tx) => (await tx.query<{ id: string }>(`select create_group('Club', 'other', 'ARS') as id`)).rows[0]!.id);
    await joinWithInvite(club, GIO, HUGO);
    await joinWithInvite(club, GIO, IRE);
    gioM = await memberId(club, GIO);
    hugoM = await memberId(club, HUGO);
    ireM = await memberId(club, IRE);
  });

  it('un miembro que no es dueño no puede eliminar el grupo', async () => {
    await expect(as(HUGO, (tx) => tx.query('select delete_group($1)', [club]))).rejects.toThrow(/NOT_OWNER/);
  });

  it('un miembro que no es dueño no puede quitar a otro con cuenta, pero sí a un invitado', async () => {
    await expect(
      as(HUGO, (tx) => tx.query('update group_members set left_at = now() where id = $1', [ireM])),
    ).rejects.toThrow(/NOT_OWNER/);
    const tio = await as(HUGO, async (tx) =>
      (await tx.query<{ id: string }>(`insert into group_members (group_id, display_name) values ($1, 'Tío') returning id`, [club])).rows[0]!.id,
    );
    await as(HUGO, (tx) => tx.query('update group_members set left_at = now() where id = $1', [tio]));
  });

  it('nadie puede quitar al dueño', async () => {
    await expect(
      as(HUGO, (tx) => tx.query('update group_members set left_at = now() where id = $1', [gioM])),
    ).rejects.toThrow(/CANNOT_REMOVE_OWNER/);
  });

  it('nadie modifica la tabla de grupos directo (ni el dueño, ni para saltear la validación de saldos)', async () => {
    await expect(
      as(GIO, (tx) => tx.query('update groups set deleted_at = now() where id = $1', [club])),
    ).rejects.toThrow(/permission denied/);
    await expect(
      as(GIO, (tx) => tx.query('update groups set created_by = $2 where id = $1', [club, HUGO])),
    ).rejects.toThrow(/permission denied/);
  });

  it('cada uno puede salirse por su cuenta con el saldo en cero', async () => {
    await as(IRE, (tx) => tx.query('update group_members set left_at = now() where id = $1', [ireM]));
    expect(await sees(IRE, club)).toBe(false);
  });

  it('si el dueño se va, la propiedad pasa al miembro con cuenta más antiguo', async () => {
    await as(GIO, (tx) => tx.query('update group_members set left_at = now() where id = $1', [gioM]));
    expect(await role(gioM)).toBe('member');
    expect(await role(hugoM)).toBe('owner');
    expect(await sees(GIO, club)).toBe(false);
  });

  it('el único miembro con cuenta no puede salir: tiene que eliminar el grupo', async () => {
    await expect(
      as(HUGO, (tx) => tx.query('update group_members set left_at = now() where id = $1', [hugoM])),
    ).rejects.toThrow(/LAST_REGISTERED_MEMBER/);
    await as(HUGO, (tx) => tx.query('select delete_group($1)', [club]));
  });

  it('created_by lo fija el servidor: no se puede cargar un pago ni un gasto a nombre de otro', async () => {
    const solo = await as(ANA, async (tx) => (await tx.query<{ id: string }>(`select create_group('Autoría', 'other', 'ARS') as id`)).rows[0]!.id);
    await joinWithInvite(solo, ANA, BETO);
    const a = await memberId(solo, ANA);
    const b = await memberId(solo, BETO);
    const pago = await as(BETO, async (tx) =>
      (await tx.query<{ created_by: string }>(
        `insert into settlements (group_id, from_member_id, to_member_id, amount_minor, currency, created_by)
         values ($1, $2, $3, 100, 'ARS', $4) returning id, created_by`,
        [solo, b, a, ANA],
      )).rows[0]!,
    );
    expect(pago.created_by).toBe(BETO);

    const gasto = await as(BETO, async (tx) => {
      const r = await tx.query<{ id: string; created_by: string }>(
        `insert into expenses (group_id, description, amount_minor, currency, created_by) values ($1, 'Directo', 100, 'ARS', $2) returning id, created_by`,
        [solo, ANA],
      );
      await tx.query(`insert into expense_payers (expense_id, member_id, amount_minor) values ($1, $2, 100)`, [r.rows[0]!.id, b]);
      await tx.query(`insert into expense_shares (expense_id, member_id, amount_minor) values ($1, $2, 100)`, [r.rows[0]!.id, b]);
      return r.rows[0]!;
    });
    expect(gasto.created_by).toBe(BETO);

    // Al editar, el autor no cambia.
    const after = await as(ANA, async (tx) =>
      (await tx.query<{ created_by: string }>(`update expenses set created_by = $2, description = 'Editado' where id = $1 returning created_by`, [gasto.id, ANA])).rows[0]!,
    );
    expect(after.created_by).toBe(BETO);
  });

  it('un gasto no se puede mover a otro grupo', async () => {
    const gasto = (await db.query<{ id: string }>(`select id from expenses where description = 'Editado'`)).rows[0]!.id;
    await expect(
      as(ANA, (tx) => tx.query('update expenses set group_id = $2 where id = $1', [gasto, tripId])),
    ).rejects.toThrow(/GROUP_IMMUTABLE/);
  });

  it('las invitaciones vencen como máximo a los 14 días', async () => {
    const r = await as(ANA, async (tx) =>
      (await tx.query<{ days: number }>(
        `insert into group_invites (group_id, created_by, expires_at) values ($1, $2, '9999-12-31')
         returning extract(epoch from (expires_at - now())) / 86400 as days`,
        [tripId, ANA],
      )).rows[0]!,
    );
    expect(Number(r.days)).toBeLessThanOrEqual(14.001);
  });
});

describe('seguridad: tokens de push', () => {
  const JUAN = '00000000-0000-0000-0000-000000000021';
  const KARA = '00000000-0000-0000-0000-000000000022';
  const tok = (s: string) => `ExponentPushToken[${s}]`;
  const register = (userId: string, token: string) =>
    as(userId, (tx) => tx.query(`select register_push_token($1, 'android')`, [token]));
  const owner = async (token: string) =>
    (await db.query<{ user_id: string }>('select user_id from push_tokens where token = $1', [token])).rows[0]?.user_id;

  beforeAll(async () => {
    await db.query(
      `insert into auth.users (id, email, raw_user_meta_data) values
       ($1, 'juan@example.com', '{"display_name":"Juan"}'),
       ($2, 'kara@example.com', '{"display_name":"Kara"}')`,
      [JUAN, KARA],
    );
  });

  it('rechaza tokens que no son de Expo', async () => {
    for (const bad of ['hola', 'ExponentPushToken[]', 'ExponentPushToken[a b]', `${tok('x')}extra`]) {
      await expect(register(JUAN, bad)).rejects.toThrow(/INVALID_PUSH_TOKEN/);
    }
    await register(JUAN, 'ExpoPushToken[nuevoFormato_1-2]');
    expect(await owner('ExpoPushToken[nuevoFormato_1-2]')).toBe(JUAN);
  });

  it('volver a registrar el propio token no cuenta como quitárselo a otro', async () => {
    for (let i = 0; i < 6; i++) await register(JUAN, tok('juan-celu'));
    expect(await owner(tok('juan-celu'))).toBe(JUAN);
  });

  it('quitarle tokens a otros usuarios tiene un límite diario', async () => {
    for (const s of ['v1', 'v2', 'v3', 'v4']) await register(JUAN, tok(s));
    for (const s of ['v1', 'v2', 'v3']) await register(KARA, tok(s));
    expect(await owner(tok('v3'))).toBe(KARA);
    await expect(register(KARA, tok('v4'))).rejects.toThrow(/PUSH_TOKEN_RATE_LIMIT/);
    expect(await owner(tok('v4'))).toBe(JUAN);
    // La víctima lo recupera al abrir la app; registrar tokens nuevos no cuenta para el límite.
    await register(JUAN, tok('v1'));
    expect(await owner(tok('v1'))).toBe(JUAN);
    await register(KARA, tok('kara-nuevo'));
    expect(await owner(tok('kara-nuevo'))).toBe(KARA);
  });

  it('cada usuario guarda como máximo 10 dispositivos: se van los más viejos', async () => {
    await db.query('delete from push_tokens where user_id = $1', [KARA]);
    for (let i = 0; i < 12; i++) {
      await register(KARA, tok(`k${i}`));
      await db.query(`update push_tokens set updated_at = now() - make_interval(mins => $2) where token = $1`, [tok(`k${i}`), 100 - i]);
    }
    const r = await db.query<{ token: string }>('select token from push_tokens where user_id = $1 order by token', [KARA]);
    expect(r.rows).toHaveLength(10);
    expect(r.rows.map((x) => x.token)).not.toContain(tok('k0'));
    expect(r.rows.map((x) => x.token)).not.toContain(tok('k1'));
  });

  it('la app no puede leer el registro de tokens quitados', async () => {
    await expect(as(JUAN, (tx) => tx.query('select * from push_token_takeovers'))).rejects.toThrow(/permission denied/);
  });
});
