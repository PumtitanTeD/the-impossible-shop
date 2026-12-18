// Offline guard: PostgreSQL preparation schema keeps the same models and relations.
import { readFileSync } from 'node:fs';
import { postgresColumns, TABLES } from './transfer-model.mjs';

const sqlite = readFileSync('prisma/schema.prisma', 'utf8').replaceAll('\r\n', '\n').trim();
const postgres = readFileSync('postgresql/schema.prisma', 'utf8').replaceAll('\r\n', '\n')
  .replace(/^\/\/ Primary PostgreSQL schema\.[^\n]*\n/, '')
  .replace('output   = "../generated/postgresql"', 'output   = "../generated/prisma"')
  .replace('provider = "postgresql"', 'provider = "sqlite"')
  .replaceAll(' @db.Timestamptz(3)', '').trim();
if (sqlite !== postgres) throw new Error('PostgreSQL model/relationship drift from SQLite schema');
const target = postgresColumns();
if (target.size !== TABLES.length || TABLES.some((table) => target.get(table).length === 0)) throw new Error('PostgreSQL baseline table/column drift');
console.log(JSON.stringify({ status: 'PASS', models: TABLES.length, timestampFields: (readFileSync('postgresql/schema.prisma', 'utf8').match(/@db\.Timestamptz\(3\)/g) ?? []).length, baselineTables: target.size }));
