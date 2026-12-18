import { defineConfig } from 'prisma/config';

// This config is used only with an explicitly selected local PostgreSQL test DB.
// The unusable fallback lets offline schema validation and diff run without a server.
export default defineConfig({
  schema: 'postgresql/schema.prisma',
  migrations: { path: 'postgresql/migrations' },
  datasource: { url: process.env.PG_PREP_DATABASE_URL ?? 'postgresql://invalid:invalid@127.0.0.1:1/ovl111_invalid' },
});
