// Explicit manual Production migration config. Never used by hosting builds.
import { defineConfig } from 'prisma/config';
import { migrationPlan } from './scripts/migrate-production.mjs';
import { configuredPostgresUrl } from './src/database-url.js';

const target = migrationPlan();

export default defineConfig({
  schema: 'postgresql/schema.prisma',
  migrations: { path: 'postgresql/migrations' },
  datasource: { url: configuredPostgresUrl(target.directUrl) },
});
