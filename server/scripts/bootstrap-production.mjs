// Manual-only Production bootstrap. Never import the Demo seed from here.
import { readFileSync } from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
import readline from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const serverRoot = resolve(fileURLToPath(new URL('..', import.meta.url)));
const readJson = name => JSON.parse(readFileSync(resolve(serverRoot, 'data', name), 'utf8'));

export function canonicalPlan() {
  const markets = readJson('markets.json');
  const products = readJson('products.json');
  const ids = new Set(products.map(item => item.id));
  const marketIds = new Set(markets.map(item => item.id));
  if (markets.length !== 4 || marketIds.size !== 4 || products.length !== 20 || ids.size !== 20 || products.some(item => !/^OVL-0(0[1-9]|1[0-9]|20)$/.test(item.id) || !marketIds.has(item.market) || !Number.isSafeInteger(item.price) || item.price <= 0 || typeof item.listed !== 'boolean')) {
    throw new Error('Canonical source does not contain exactly four markets and twenty valid products');
  }
  if (products.filter(item => item.listed).length !== 16) throw new Error('Canonical source does not contain exactly sixteen listings');
  if (products.some(item => item.likes?.length || item.reviews?.length)) throw new Error('Canonical source contains Demo social records');
  return { markets, products, listings: products.filter(item => item.listed).map(item => ({ productId: item.id, price: item.price })) };
}

export function initialRecords(plan, officialId) {
  if (!officialId) throw new Error('Official account identity is required');
  return {
    products: plan.products.map(item => ({ id: item.id, name: item.name, description: item.description, marketId: item.market, creatorId: officialId, ownerId: officialId, rarity: item.rarity, image: item.image })),
    listings: plan.listings.map(item => ({ productId: item.productId, sellerId: officialId, price: item.price })),
  };
}

export function productionTarget(env = process.env) {
  if (env.NODE_ENV !== 'production' || env.OVL_DB_ENVIRONMENT !== 'production') throw new Error('Production mode and environment identification are required');
  if (!env.PRODUCTION_DATABASE_URL) throw new Error('PRODUCTION_DATABASE_URL is required');
  let url;
  try { url = new URL(env.PRODUCTION_DATABASE_URL); } catch { throw new Error('Invalid Production database target'); }
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.hostname || !url.username || !url.password || !url.pathname.slice(1) || /YOUR-|PROJECT-|POOLER-HOST|invalid/i.test(env.PRODUCTION_DATABASE_URL)) throw new Error('Invalid Production database target');
  const host = url.hostname.toLowerCase();
  const username = decodeURIComponent(url.username).toLowerCase();
  const database = decodeURIComponent(url.pathname.slice(1)).toLowerCase();
  const supabase = host.endsWith('.supabase.com') || host.endsWith('.supabase.co');
  if (!supabase) throw new Error('Production requires a dedicated Supabase PostgreSQL target');
  const projectRef = host.startsWith('db.') ? host.split('.')[1] : username.includes('.') ? username.split('.')[1] : '';
  if (supabase && !projectRef) throw new Error('Supabase project identity is unavailable');
  const identity = supabase ? `supabase:${projectRef}:${database}` : `postgres:${host}:${url.port || '5432'}:${database}:${username}`;
  const fingerprint = `sha256:${createHash('sha256').update(identity).digest('hex').slice(0, 12)}`;
  if (!env.OVL_PRODUCTION_DB_FINGERPRINT || !env.OVL_DEVELOPMENT_DB_FINGERPRINT || fingerprint !== env.OVL_PRODUCTION_DB_FINGERPRINT.toLowerCase() || fingerprint === env.OVL_DEVELOPMENT_DB_FINGERPRINT.toLowerCase()) throw new Error('Production target fingerprint is missing, mismatched or shared with Development');
  if (env.DATABASE_URL && env.DATABASE_URL === env.PRODUCTION_DATABASE_URL) throw new Error('Production and Development URLs must not be shared');
  return { fingerprint };
}

async function readPassword() {
  if (!process.stdin.isTTY || !process.stdin.setRawMode) throw new Error('An interactive terminal is required');
  process.stdout.write('Official account password (hidden): ');
  return new Promise((resolvePassword, reject) => {
    let value = '';
    process.stdin.setRawMode(true);
    process.stdin.resume();
    process.stdin.setEncoding('utf8');
    const onData = chunk => {
      for (const character of chunk) {
        if (character === '\r' || character === '\n') { process.stdin.off('data', onData); process.stdin.setRawMode(false); process.stdin.pause(); process.stdout.write('\n'); resolvePassword(value); return; }
        if (character === '\u0003') { process.stdin.off('data', onData); process.stdin.setRawMode(false); process.stdin.pause(); reject(new Error('Cancelled')); return; }
        if (character === '\u007f' || character === '\b') value = value.slice(0, -1);
        else if (character >= ' ') value += character;
      }
    };
    process.stdin.on('data', onData);
  });
}

async function main() {
  const mode = process.argv[2];
  if (!['--dry-run', '--apply'].includes(mode)) throw new Error('Use --dry-run or --apply');
  const plan = canonicalPlan();
  if (mode === '--dry-run') {
    const target = process.env.PRODUCTION_DATABASE_URL ? productionTarget() : null;
    console.log(JSON.stringify({ markets: plan.markets.length, products: plan.products.length, listings: plan.listings.length, target: target?.fingerprint ?? 'NOT_CONFIGURED', creatorAttribution: 'OFFICIAL_SHOP_APPROVED', initialDreamCoin: 10000, initialDreamCoinOwnerConfirmation: process.env.OVL_INITIAL_DC_OWNER_CONFIRMATION === '10000' ? 'CONFIRMED' : 'REQUIRED', databaseConnected: false }, null, 2));
    return;
  }
  const target = productionTarget();
  if (process.env.OVL_PRODUCTION_BOOTSTRAP_CONFIRM !== 'INITIALIZE_EMPTY_PRODUCTION_DATABASE') throw new Error('Explicit Production bootstrap authorization is required');
  if (process.env.OVL_INITIAL_DC_OWNER_CONFIRMATION !== '10000') throw new Error('Owner confirmation of the existing 10000 DC grant is required before creating Production accounts');
  const username = process.env.OVL_OFFICIAL_USERNAME?.trim().toLowerCase() ?? '';
  const email = process.env.OVL_OFFICIAL_EMAIL?.trim().toLowerCase() ?? '';
  const displayName = process.env.OVL_OFFICIAL_DISPLAY_NAME?.trim() ?? '';
  if (!/^[a-z][a-z0-9_]{2,29}$/.test(username) || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || displayName.length < 2 || displayName.length > 80) throw new Error('Official account username, email and display name are required');
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try { if ((await rl.question(`Initialize empty target ${target.fingerprint}? Type the fingerprint: `)).trim().toLowerCase() !== target.fingerprint) throw new Error('Bootstrap confirmation did not match'); }
  finally { rl.close(); }
  const password = await readPassword();
  if (password.length < 12 || password.length > 128 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) throw new Error('Password must be 12–128 characters with a letter and a number');
  const { hashPassword } = await import('../dist/src/services/auth.js');
  const { createDatabase } = await import('../dist/src/db.js');
  const { Prisma } = await import('../dist/generated/postgresql/client.js');
  const db = createDatabase();
  try {
    const passwordHash = await hashPassword(password);
    const ownerId = randomUUID();
    const records = initialRecords(plan, ownerId);
    await db.$transaction(async tx => {
      const counts = await Promise.all([tx.user.count(), tx.market.count(), tx.product.count(), tx.listing.count(), tx.walletTransaction.count(), tx.securityAuditLog.count()]);
      if (counts.some(count => count !== 0)) throw new Error('Production database is already populated; bootstrap refused');
      await tx.user.create({ data: { id: ownerId, name: displayName, role: 'ADMIN', kind: 'REGISTERED', status: 'ACTIVE', credential: { create: { username, email, passwordHash } }, profile: { create: { displayName, visibility: 'PRIVATE' } }, preference: { create: {} }, wallet: { create: { balance: 0 } } } });
      for (const market of plan.markets) await tx.market.create({ data: market });
      for (const item of records.products) {
        await tx.product.create({ data: item });
        await tx.ownershipEvent.create({ data: { productId: item.id, toUserId: ownerId } });
      }
      for (const listing of records.listings) await tx.listing.create({ data: listing });
      await tx.securityAuditLog.create({ data: { userId: ownerId, action: 'PRODUCTION_BOOTSTRAP' } });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 30000 });
    console.log('Production bootstrap completed; official email remains unverified until delivery is configured.');
  } finally { await db.$disconnect(); }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(error => { console.error(error instanceof Error ? error.message : 'Bootstrap failed'); process.exitCode = 1; });
