import { resolve } from 'node:path';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { PrismaClient } from '../generated/prisma/client.js';

// Legacy SQLite data and isolated regression fixtures only. The running API uses db.ts.
export function defaultDatabaseUrl(): string {
  return `file:${resolve('prisma/dev.db').replaceAll('\\', '/')}`;
}

export function createDatabase(url = process.env.SQLITE_DATABASE_URL ?? defaultDatabaseUrl()): PrismaClient {
  return new PrismaClient({ adapter: new PrismaBetterSqlite3({ url }) });
}

export type SqliteDatabase = ReturnType<typeof createDatabase>;
