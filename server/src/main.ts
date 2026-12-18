import { createApp } from './app.js';
import { createDatabase } from './db.js';
import { authConfig } from './config.js';

const config = authConfig();
const db = createDatabase();
try {
  await db.$connect();
} catch {
  await db.$disconnect();
  throw new Error('Supabase PostgreSQL connection failed; check server/.env and run npm run db:check');
}
const app = await createApp(db, { config });
const port = Number(process.env.PORT ?? 4311);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be an integer from 1 to 65535');
const close = async () => { await app.close(); await db.$disconnect(); };
process.on('SIGINT', () => { void close().then(() => process.exit(0)); });
process.on('SIGTERM', () => { void close().then(() => process.exit(0)); });
await app.listen({ host: '127.0.0.1', port });
console.log(`The Impossible Shop demo API at http://127.0.0.1:${port}`);
