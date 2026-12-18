import { defineConfig } from 'prisma/config';
import { resolve } from 'node:path';

const localDatabaseUrl = `file:${resolve('prisma/dev.db').replaceAll('\\', '/')}`;
export default defineConfig({
  schema: 'schema.prisma',
  migrations: { path: 'migrations', seed: 'tsx prisma/seed.ts' },
  datasource: { url: process.env.DATABASE_URL?.startsWith('file:') ? process.env.DATABASE_URL : localDatabaseUrl },
});
