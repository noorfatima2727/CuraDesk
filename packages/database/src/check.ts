import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { createPrismaClient } from './index';

async function main(): Promise<void> {
  const envFile = resolve(__dirname, '../../../.env');

  if (existsSync(envFile)) {
    process.loadEnvFile(envFile);
  }

  const connectionString = process.env.DATABASE_URL;

  if (!connectionString) {
    throw new Error('DATABASE_URL is not configured.');
  }

  const database = createPrismaClient(connectionString);

  try {
    await database.$queryRaw`SELECT 1`;
    console.log('Database connection successful.');
  } finally {
    await database.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error('Database connection failed:', error);
  process.exitCode = 1;
});
