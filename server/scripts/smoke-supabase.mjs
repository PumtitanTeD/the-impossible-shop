// Read-only API smoke check against the configured Supabase database.
// Run after npm run build and after migration/import/verification.
import { createDatabase } from '../dist/src/db.js';
import { createApp } from '../dist/src/app.js';

const db = createDatabase();
let app;
try {
  await db.$connect();
  app = await createApp(db);
  const routes = ['/health', '/markets', '/products?limit=100', '/openapi.json'];
  const results = {};
  for (const path of routes) {
    const response = await app.inject({ method: 'GET', url: path });
    results[path] = response.statusCode;
    if (response.statusCode !== 200) throw new Error(`Read-only API smoke failed on ${path}: HTTP ${response.statusCode}`);
  }
  console.log(JSON.stringify({ status: 'PASS', results }));
} finally {
  await app?.close();
  await db.$disconnect();
}
