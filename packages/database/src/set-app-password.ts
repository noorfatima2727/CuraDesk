import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { setAppPassword } from './app-password';

async function main(): Promise<void> {
  const envFile = resolve(__dirname, '../../../.env');
  if (existsSync(envFile)) process.loadEnvFile(envFile);
  const { MIGRATION_DATABASE_URL: ownerUrl, APP_DB_PASSWORD: password } = process.env;
  if (!ownerUrl || !password) {
    throw new Error('Set MIGRATION_DATABASE_URL and APP_DB_PASSWORD in .env');
  }
  await setAppPassword(ownerUrl, password);
  console.log('clinic_app password updated.');
}

main().catch((error: unknown) => {
  // Message only: never print connection strings or SQL.
  console.error(error instanceof Error ? error.message : 'Password setup failed');
  process.exitCode = 1;
});
