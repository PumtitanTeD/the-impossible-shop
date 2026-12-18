import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'prisma/config';
import { configuredPostgresUrl } from './src/database-url.js';

const envPath = resolve('.env');
if (process.env.NODE_ENV !== 'production' && existsSync(envPath)) process.loadEnvFile(envPath);

export default defineConfig({
  schema: 'postgresql/schema.prisma',
  migrations: { path: 'postgresql/migrations' },
  // The unusable fallback permits offline generate/validate.
  datasource: { url: configuredPostgresUrl(process.env.NODE_ENV === 'production' ? 'postgresql://invalid:invalid@127.0.0.1:1/ovl111_invalid' : process.env.DIRECT_URL || process.env.DATABASE_URL || 'postgresql://invalid:invalid@127.0.0.1:1/ovl111_invalid') },
});
