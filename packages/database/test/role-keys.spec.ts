import { A, ids, startDatabase, type TestDatabase } from './helpers/postgres';

let db: TestDatabase;
beforeAll(async () => {
  db = await startDatabase();
});
afterAll(async () => {
  await db?.stop();
});

const reserved = ['OWNER', 'MANAGER', 'RECEPTIONIST', 'DOCTOR_STAFF'];
const characters: [string, string][] = [
  ['space', ' '],
  ['tab', '\t'],
  ['line feed', '\n'],
  ['carriage return', '\r'],
  ['vertical tab', '\v'],
  ['form feed', '\f'],
  ['no-break space', '\u00a0'],
  ['em space', '\u2003'],
  ['ideographic space', '\u3000'],
  ['zero-width space', '\u200b'],
  ['byte order mark', '\ufeff'],
];
const disguised = reserved.flatMap((key) =>
  characters.flatMap(([label, c]) => [
    [`${label} before ${key}`, c + key],
    [`${label} after ${key}`, key + c],
    [`${label} around ${key}`, c + key + c],
    [`${label} inside ${key}`, key.slice(0, 2) + c + key.slice(2)],
  ]),
);
const lookalikes = [
  ['lower case', 'owner'],
  ['mixed case', 'Manager'],
  ['Cyrillic O', '\u041eWNER'],
  ['full-width letters', '\uff2f\uff37\uff2e\uff25\uff32'],
  ['empty key', ''],
  ['leading digit', '1OWNER'],
];

const insert = `INSERT INTO roles (organization_id,scope_id,key,name,updated_at)
  VALUES ('${A}','${A}',$1,'x',now())`;
const rejected = /roles_(key_format|reserved_system_key)_check/;

it.each(reserved)('rejects the exact system key %s', async (key) => {
  await expect(db.asTenant(A, insert, [key])).rejects.toThrow(
    /roles_reserved_system_key_check/,
  );
});

it.each([...disguised, ...lookalikes])('rejects %s', async (_label, key) => {
  await expect(db.asTenant(A, insert, [key])).rejects.toThrow(rejected);
});

it.each(['OWNER', 'OWNER\t', '\nMANAGER'])(
  'rejects renaming a clinic role to %j',
  async (key) => {
    await expect(
      db.asTenant(A, `UPDATE roles SET key = $1 WHERE id = '${ids.roleA}'`, [key]),
    ).rejects.toThrow(rejected);
  },
);

it('also applies to the migration owner', async () => {
  await expect(db.owner.query(insert, ['OWNER\t'])).rejects.toThrow(
    /roles_key_format_check/,
  );
});

it.each(['NURSE_2', 'SENIOR_DOCTOR', 'OWNER_ASSISTANT'])(
  'accepts the clinic key %s',
  async (key) => {
    expect((await db.asTenant(A, insert, [key])).rowCount).toBe(1);
  },
);
