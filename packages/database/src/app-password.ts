import { createHash, createHmac, pbkdf2Sync, randomBytes } from 'node:crypto';
import { Client } from 'pg';

// SCRAM verifier built locally, so the plain password never reaches the server or its logs.
function scramVerifier(password: string): string {
  const salt = randomBytes(16);
  const salted = pbkdf2Sync(password, salt, 4096, 32, 'sha256');
  const hmac = (text: string) => createHmac('sha256', salted).update(text).digest();
  const stored = createHash('sha256').update(hmac('Client Key')).digest('base64');
  return `SCRAM-SHA-256$4096:${salt.toString('base64')}$${stored}:${hmac('Server Key').toString('base64')}`;
}

export async function setAppPassword(ownerUrl: string, password: string): Promise<void> {
  if (!/^[\x21-\x7e]{16,}$/.test(password) || password.startsWith('replace_')) {
    throw new Error(
      'APP_DB_PASSWORD needs 16+ characters, no spaces, not the sample value',
    );
  }
  const client = new Client({ connectionString: ownerUrl });
  await client.connect();
  try {
    const literal = client.escapeLiteral(scramVerifier(password));
    await client.query(`ALTER ROLE clinic_app LOGIN PASSWORD ${literal}`);
  } finally {
    await client.end();
  }
}
