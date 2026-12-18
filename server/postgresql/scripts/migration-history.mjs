export const REQUIRED_MIGRATIONS = [
  '20261018000100_initial',
  '20261018000200_integrity',
  '20261018000300_supabase_private_tables',
];

export async function assertMigrationHistory(client) {
  const { rows } = await client.query('SELECT migration_name, finished_at, rolled_back_at FROM public._prisma_migrations');
  for (const name of REQUIRED_MIGRATIONS) {
    const matches = rows.filter((row) => row.migration_name === name && row.finished_at && !row.rolled_back_at);
    if (matches.length !== 1) throw new Error(`PostgreSQL migration is missing or incomplete: ${name}`);
  }
  if (rows.some((row) => !row.finished_at && !row.rolled_back_at)) throw new Error('PostgreSQL has an unfinished migration; inspect it before import');
}
