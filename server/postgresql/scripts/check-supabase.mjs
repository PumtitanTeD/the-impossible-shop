import { connect, postgresClient } from './supabase-connection.mjs';
import { TABLES } from './transfer-model.mjs';

const client = postgresClient();
try {
  await connect(client);
  const result = await client.query("SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE'");
  const names = new Set(result.rows.map((row) => row.table_name));
  const present = TABLES.filter((name) => names.has(name));
  const migrated = names.has('_prisma_migrations');
  console.log(JSON.stringify({ connection: 'ok', appTablesPresent: present.length, expectedAppTables: TABLES.length, migrationHistoryPresent: migrated }));
  if (process.argv.includes('--preflight') && present.length > 0 && !migrated) throw new Error('App tables exist without Prisma PostgreSQL migration history; inspect the target before migrating');
} finally {
  await client.end().catch(() => {});
}
