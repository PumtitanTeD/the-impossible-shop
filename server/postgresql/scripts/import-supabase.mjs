import { TABLES, normalize } from './transfer-model.mjs';
import { readTransfer } from './transfer-input.mjs';
import { connect, postgresClient } from './supabase-connection.mjs';
import { assertMigrationHistory } from './migration-history.mjs';
import { assertDatabaseWriteAuthorized } from '../../scripts/database-write-guard.mjs';

assertDatabaseWriteAuthorized('import', 'migration');
const { manifest, tables, columns } = readTransfer(process.argv[2]);
const client = postgresClient();
let inTransaction = false;
try {
  await connect(client);
  await assertMigrationHistory(client);
  await client.query('BEGIN');
  inTransaction = true;
  await client.query("SET LOCAL statement_timeout = '5min'");
  for (const table of TABLES) await client.query(`LOCK TABLE "${table}" IN ACCESS EXCLUSIVE MODE`);
  for (const table of TABLES) {
    const { rows } = await client.query(`SELECT count(*)::int AS n FROM "${table}"`);
    if (rows[0].n !== 0) throw new Error(`Target ${table} is not empty; import refused to prevent duplicates or overwrites`);
  }
  for (const table of TABLES) {
    const fields = columns.get(table);
    const names = fields.map(({ name }) => `"${name}"`).join(', ');
    const placeholders = fields.map((_, index) => `$${index + 1}`).join(', ');
    for (const row of tables[table]) {
      const values = fields.map(({ name, type }) => normalize(row[name], type));
      await client.query(`INSERT INTO "${table}" (${names}) VALUES (${placeholders})`, values);
    }
  }
  await client.query('COMMIT');
  inTransaction = false;
  console.log(JSON.stringify({ status: 'IMPORTED', tables: TABLES.length, rows: Object.values(manifest.counts).reduce((n, value) => n + value, 0), sessionsCarried: 0 }));
} catch (error) {
  if (inTransaction) await client.query('ROLLBACK').catch(() => {});
  throw error;
} finally {
  await client.end().catch(() => {});
}
