import { Pool } from 'pg';
import { A, B, SYSTEM, ids, startDatabase, type TestDatabase } from './helpers/postgres';

let db: TestDatabase;
beforeAll(async () => {
  db = await startDatabase();
});
afterAll(async () => {
  await db?.stop();
});

const tables = [
  'organizations',
  'users',
  'roles',
  'permissions',
  'role_permissions',
  'memberships',
  'locations',
  'membership_locations',
];
const count = async (tenant: string | null, table: string) =>
  (await db.asTenant(tenant, `SELECT 1 AS x FROM ${table}`)).rowCount;

describe.each([
  ['missing', null],
  ['empty', ''],
])('%s tenant context', (_label, tenant) => {
  it.each(tables)('shows nothing from %s', async (table) => {
    expect(await count(tenant, table)).toBe(0);
  });
  it('rejects an insert', async () => {
    await expect(
      db.asTenant(
        tenant,
        `INSERT INTO locations (organization_id,name,updated_at) VALUES ('${A}','x',now())`,
      ),
    ).rejects.toThrow(/row-level security/);
  });
});

it('Clinic A cannot read Clinic B rows', async () => {
  const where: Record<string, string> = {
    organizations: `id = '${B}'`,
    users: `id = '${ids.userB}'`,
    roles: `id = '${ids.roleB}'`,
    role_permissions: `role_id = '${ids.roleB}'`,
    memberships: `organization_id = '${B}'`,
    locations: `organization_id = '${B}'`,
    membership_locations: `organization_id = '${B}'`,
  };
  for (const [table, condition] of Object.entries(where)) {
    const result = await db.asTenant(A, `SELECT 1 AS x FROM ${table} WHERE ${condition}`);
    expect([table, result.rowCount]).toEqual([table, 0]);
  }
});

it.each([
  `INSERT INTO locations (organization_id,name,updated_at) VALUES ('${B}','x',now())`,
  `INSERT INTO roles (organization_id,scope_id,key,name,updated_at) VALUES ('${B}','${B}','X','x',now())`,
  `INSERT INTO role_permissions (role_id,permission_id) VALUES ('${ids.roleB}','${ids.permission}')`,
  `INSERT INTO membership_locations (organization_id,membership_id,location_id)
   VALUES ('${B}','${ids.memberB}','${ids.locationB}')`,
])('Clinic A cannot insert into Clinic B: %s', async (sql) => {
  await expect(db.asTenant(A, sql)).rejects.toThrow(/row-level security/);
});

it.each([
  `UPDATE organizations SET name = 'x' WHERE id = '${B}'`,
  `UPDATE locations SET name = 'x' WHERE id = '${ids.locationB}'`,
  `UPDATE memberships SET status = 'DISABLED' WHERE id = '${ids.memberB}'`,
  `UPDATE roles SET name = 'x' WHERE id = '${ids.roleB}'`,
  `UPDATE roles SET name = 'x' WHERE organization_id IS NULL`,
  `DELETE FROM membership_locations WHERE organization_id = '${B}'`,
  `DELETE FROM roles WHERE id = '${ids.roleB}'`,
  `DELETE FROM roles WHERE organization_id IS NULL`,
  `DELETE FROM role_permissions WHERE role_id = '${ids.roleB}'`,
])('Clinic A changes no rows with: %s', async (sql) => {
  expect((await db.asTenant(A, sql)).rowCount).toBe(0);
});

it.each([
  `DELETE FROM locations WHERE id = '${ids.locationA}'`,
  `DELETE FROM locations WHERE id = '${ids.locationB}'`,
  `DELETE FROM memberships WHERE id = '${ids.memberA}'`,
  `DELETE FROM memberships WHERE id = '${ids.memberB}'`,
])('denies hard delete: %s', async (sql) => {
  await expect(db.asTenant(A, sql)).rejects.toThrow(/permission denied/);
});

it.each([
  `UPDATE locations SET is_active = false WHERE id = '${ids.locationA}'`,
  `UPDATE memberships SET status = 'DISABLED' WHERE id = '${ids.memberA}'`,
])('allows deactivation in its own clinic: %s', async (sql) => {
  expect((await db.asTenant(A, sql)).rowCount).toBe(1);
});

it('reads system roles and its own roles only', async () => {
  expect(await count(A, 'roles')).toBe(5);
});

it('cannot move a row or a role into another scope', async () => {
  await expect(
    db.asTenant(A, `UPDATE locations SET organization_id = '${B}'`),
  ).rejects.toThrow(/permission denied/);
  await expect(
    db.asTenant(A, `UPDATE roles SET organization_id = NULL, scope_id = '${SYSTEM}'`),
  ).rejects.toThrow(/permission denied/);
  await expect(
    db.asTenant(
      A,
      `INSERT INTO roles (organization_id,scope_id,key,name,updated_at)
     VALUES (NULL,'${SYSTEM}','ROOT','x',now())`,
    ),
  ).rejects.toThrow(/row-level security/);
});

it('cannot add permissions to a system role', async () => {
  await expect(
    db.asTenant(
      A,
      `INSERT INTO role_permissions (role_id,permission_id)
     SELECT id, '${ids.permission}' FROM roles WHERE key = 'OWNER'`,
    ),
  ).rejects.toThrow(/row-level security/);
});

it('rejects the migration owner promoting an assigned role', async () => {
  await expect(
    db.owner.query(
      `UPDATE roles SET organization_id = NULL, scope_id = '${SYSTEM}' WHERE id = '${ids.roleA}'`,
    ),
  ).rejects.toThrow(/memberships_role_scope_id_role_id_fkey/);
});

it('rejects cross-clinic role and location relationships', async () => {
  await expect(
    db.asTenant(
      A,
      `UPDATE memberships SET role_scope_id = '${B}', role_id = '${ids.roleB}'`,
    ),
  ).rejects.toThrow(/memberships_role_scope_check/);
  await expect(
    db.asTenant(
      A,
      `UPDATE memberships SET role_scope_id = '${A}', role_id = '${ids.roleB}'`,
    ),
  ).rejects.toThrow(/foreign key/);
  await expect(
    db.asTenant(
      A,
      `INSERT INTO membership_locations (organization_id,membership_id,location_id)
     VALUES ('${A}','${ids.memberA}','${ids.locationB}')`,
    ),
  ).rejects.toThrow(/foreign key/);
});

it('does not leak context on a reused connection, after commit or rollback', async () => {
  const client = await db.pool.connect();
  try {
    for (const end of ['COMMIT', 'ROLLBACK']) {
      await client.query('BEGIN');
      await client.query("SELECT set_config('app.tenant_id', $1, true)", [A]);
      expect((await client.query('SELECT 1 FROM locations')).rowCount).toBe(1);
      await client.query(end);
      expect((await client.query('SELECT 1 FROM locations')).rowCount).toBe(0);
    }
  } finally {
    client.release();
  }
});

it('keeps parallel transactions apart', async () => {
  const pool = new Pool({ connectionString: db.appUrl, max: 4 });
  try {
    await Promise.all(
      Array.from({ length: 40 }, async (_, n) => {
        const tenant = n % 2 ? A : B;
        const client = await pool.connect();
        try {
          await client.query('BEGIN');
          await client.query("SELECT set_config('app.tenant_id', $1, true)", [tenant]);
          const { rows } = await client.query('SELECT organization_id FROM locations');
          expect(rows).toEqual([{ organization_id: tenant }]);
          await client.query('COMMIT');
        } finally {
          client.release();
        }
      }),
    );
  } finally {
    await pool.end();
  }
});
