import { A, startDatabase, type TestDatabase } from './helpers/postgres';

let db: TestDatabase;
beforeAll(async () => {
  db = await startDatabase();
});
afterAll(async () => {
  await db?.stop();
});

it('clinic_app has no elevated attributes, memberships or owned objects', async () => {
  const { rows } = await db.owner.query(`
    SELECT rolsuper, rolbypassrls, rolcreatedb, rolcreaterole, rolreplication,
      (SELECT count(*)::int FROM pg_auth_members WHERE member = r.oid) AS memberships,
      (SELECT count(*)::int FROM pg_class WHERE relowner = r.oid) AS owned
    FROM pg_roles r WHERE rolname = 'clinic_app'`);
  expect(rows[0]).toEqual({
    rolsuper: false,
    rolbypassrls: false,
    rolcreatedb: false,
    rolcreaterole: false,
    rolreplication: false,
    memberships: 0,
    owned: 0,
  });
});

// Any public table except Prisma's own bookkeeping must enable and force RLS.
const unprotectedTables = `
  SELECT relname FROM pg_class
  WHERE relnamespace = 'public'::regnamespace AND relkind IN ('r', 'p')
    AND relname <> '_prisma_migrations'
    AND NOT (relrowsecurity AND relforcerowsecurity)
  ORDER BY relname`;

it('every application table enables and forces RLS', async () => {
  expect((await db.owner.query(unprotectedTables)).rows).toEqual([]);
});

it.each([
  ['without RLS', ''],
  ['enabled but not forced', 'ALTER TABLE future_table ENABLE ROW LEVEL SECURITY'],
  ['forced but not enabled', 'ALTER TABLE future_table FORCE ROW LEVEL SECURITY'],
])('the RLS check catches a new table %s', async (_label, alter) => {
  await db.owner.query('BEGIN');
  try {
    await db.owner.query('CREATE TABLE future_table (id int)');
    if (alter) await db.owner.query(alter);
    const { rows } = await db.owner.query(unprotectedTables);
    expect(rows).toEqual([{ relname: 'future_table' }]);
  } finally {
    await db.owner.query('ROLLBACK');
  }
});

it.each([
  'SELECT password_hash FROM users',
  'SELECT is_platform_admin FROM users',
  'SELECT * FROM users',
  "UPDATE users SET name = 'x'",
  'UPDATE users SET is_platform_admin = true',
  "UPDATE organizations SET status = 'SUSPENDED'",
  "INSERT INTO permissions (key) VALUES ('x.y')",
  'CREATE TABLE public.t (id int)',
  'CREATE TEMP TABLE t (id int)',
  'ALTER TABLE locations DISABLE ROW LEVEL SECURITY',
])('denies: %s', async (sql) => {
  await expect(db.asTenant(A, sql)).rejects.toThrow(/permission denied|must be owner/);
});

it('allows the safe user columns', async () => {
  const { rows } = await db.asTenant(A, 'SELECT id, email, name FROM users');
  expect(rows).toHaveLength(1);
});
