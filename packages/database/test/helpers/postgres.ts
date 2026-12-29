import { randomBytes } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { PostgreSqlContainer } from '@testcontainers/postgresql';
import { Client, Pool } from 'pg';
import { setAppPassword } from '../../src/app-password';

export const A = 'aaaaaaaa-0000-4000-8000-000000000001';
export const B = 'bbbbbbbb-0000-4000-8000-000000000002';
export const SYSTEM = '00000000-0000-0000-0000-000000000000';
export const id = (n: number) => `cccccccc-0000-4000-8000-${String(n).padStart(12, '0')}`;
export const ids = {
  userA: id(1),
  userB: id(2),
  roleA: id(3),
  roleB: id(4),
  memberA: id(5),
  memberB: id(6),
  locationA: id(7),
  locationB: id(8),
  permission: id(9),
};

async function migrate(owner: Client): Promise<void> {
  const dir = resolve(__dirname, '../../prisma/migrations');
  for (const name of readdirSync(dir).sort()) {
    if (!statSync(join(dir, name)).isDirectory()) continue;
    await owner.query(readFileSync(join(dir, name, 'migration.sql'), 'utf8'));
  }
}

async function seed(owner: Client): Promise<void> {
  const i = ids;
  await owner.query(`
    INSERT INTO organizations (id,name,slug,updated_at) VALUES
      ('${A}','Clinic A','clinic-a',now()), ('${B}','Clinic B','clinic-b',now());
    INSERT INTO users (id,email,password_hash,name,updated_at) VALUES
      ('${i.userA}','a@example.test','x','A',now()), ('${i.userB}','b@example.test','x','B',now());
    INSERT INTO roles (id,organization_id,scope_id,key,name,updated_at) VALUES
      ('${i.roleA}','${A}','${A}','NURSE','Nurse',now()),
      ('${i.roleB}','${B}','${B}','NURSE','Nurse',now());
    INSERT INTO memberships (id,organization_id,user_id,role_scope_id,role_id,updated_at) VALUES
      ('${i.memberA}','${A}','${i.userA}','${A}','${i.roleA}',now()),
      ('${i.memberB}','${B}','${i.userB}','${B}','${i.roleB}',now());
    INSERT INTO locations (id,organization_id,name,updated_at) VALUES
      ('${i.locationA}','${A}','Main A',now()), ('${i.locationB}','${B}','Main B',now());
    INSERT INTO membership_locations (organization_id,membership_id,location_id) VALUES
      ('${B}','${i.memberB}','${i.locationB}');
    INSERT INTO permissions (id,key) VALUES ('${i.permission}','location.read');
    INSERT INTO role_permissions (role_id,permission_id) VALUES ('${i.roleB}','${i.permission}');
  `);
}

export async function startDatabase() {
  const container = await new PostgreSqlContainer('postgres:18-alpine').start();
  const ownerUrl = container.getConnectionUri();
  const owner = new Client({ connectionString: ownerUrl });
  await owner.connect();
  await migrate(owner);
  await seed(owner);

  const password = randomBytes(24).toString('base64url');
  await setAppPassword(ownerUrl, password);
  await setAppPassword(ownerUrl, password); // safe to repeat
  const url = new URL(ownerUrl);
  url.username = 'clinic_app';
  url.password = password;
  const appUrl = url.toString();
  const pool = new Pool({ connectionString: appUrl, max: 1 });

  // Runs SQL as clinic_app in one transaction that is always rolled back.
  async function asTenant(tenant: string | null, sql: string, values: unknown[] = []) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      if (tenant !== null) {
        await client.query("SELECT set_config('app.tenant_id', $1, true)", [tenant]);
      }
      return await client.query(sql, values);
    } finally {
      await client.query('ROLLBACK');
      client.release();
    }
  }

  async function stop() {
    await pool.end();
    await owner.end();
    await container.stop();
  }

  return { owner, pool, appUrl, asTenant, stop };
}
export type TestDatabase = Awaited<ReturnType<typeof startDatabase>>;
