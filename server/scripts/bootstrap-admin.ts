import { randomUUID } from 'node:crypto';
import readline from 'node:readline/promises';
import { z } from 'zod';
import { createDatabase } from '../src/db.js';
import { hashPassword } from '../src/services/auth.js';
import { assertDatabaseWriteAuthorized } from './database-write-guard.mjs';

async function readHidden(label: string): Promise<string> {
  if (!process.stdin.isTTY || !process.stdin.setRawMode) throw new Error('Run bootstrap in an interactive local terminal');
  process.stdout.write(label);
  return new Promise((resolve, reject) => {
    let secret = '';
    process.stdin.setRawMode(true);
    process.stdin.resume();
    process.stdin.setEncoding('utf8');
    const onData = (chunk: string) => {
      for (const character of chunk) {
        if (character === '\r' || character === '\n') {
          process.stdin.off('data', onData);
          process.stdin.setRawMode(false);
          process.stdin.pause();
          process.stdout.write('\n');
          resolve(secret);
          return;
        }
        if (character === '\u0003') {
          process.stdin.off('data', onData);
          process.stdin.setRawMode(false);
          process.stdin.pause();
          reject(new Error('Cancelled'));
          return;
        }
        if (character === '\u007f' || character === '\b') secret = secret.slice(0, -1);
        else if (character >= ' ') secret += character;
      }
    };
    process.stdin.on('data', onData);
  });
}

assertDatabaseWriteAuthorized('admin-bootstrap', 'runtime');
const db = createDatabase();
try {
  if (process.env.NODE_ENV === 'production') throw new Error('Local bootstrap is disabled in production mode');
  const existing = await db.user.count({ where: { role: 'ADMIN', kind: 'REGISTERED', status: 'ACTIVE' } });
  if (existing) throw new Error('An active registered admin already exists. Use the authenticated admin API for role changes.');
  const usernameSchema = z.string().regex(/^[a-z][a-z0-9_]{2,29}$/);
  const emailSchema = z.email().max(254);
  const displayNameSchema = z.string().min(2).max(80);
  const passwordSchema = z.string().min(12).max(128).regex(/[A-Za-z]/).regex(/[0-9]/);
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  let username = '';
  let email = '';
  let displayName = '';
  try {
    while (!username) {
      const value = (await rl.question('Admin username: ')).trim().toLowerCase();
      if (!usernameSchema.safeParse(value).success) {
        console.error('Use 3–30 characters: start with a letter, then letters, digits or underscores.');
      } else if (await db.userCredential.findUnique({ where: { username: value }, select: { userId: true } })) {
        console.error('This username is already in use.');
      } else username = value;
    }
    while (!email) {
      const value = (await rl.question('Admin email: ')).trim().toLowerCase();
      if (!emailSchema.safeParse(value).success) console.error('Enter a valid email address.');
      else if (await db.userCredential.findUnique({ where: { email: value }, select: { userId: true } })) console.error('This email is already in use.');
      else email = value;
    }
    while (!displayName) {
      const value = (await rl.question('Display name: ')).trim();
      if (!displayNameSchema.safeParse(value).success) console.error('Display name must be 2–80 characters.');
      else displayName = value;
    }
  } finally {
    rl.close();
  }
  let password = '';
  while (!password) {
    const value = await readHidden('Password (hidden): ');
    if (!passwordSchema.safeParse(value).success) {
      console.error('Password must be 12–128 characters and contain a letter and a number.');
      continue;
    }
    const confirm = await readHidden('Confirm password (hidden): ');
    if (value !== confirm) console.error('Passwords do not match. Try again.');
    else password = value;
  }
  const hash = await hashPassword(password);
  const id = randomUUID();
  await db.$transaction(async (tx) => {
    await tx.user.create({ data: {
      id, name: displayName, role: 'ADMIN', kind: 'REGISTERED', status: 'ACTIVE',
      credential: { create: { username, email, passwordHash: hash } },
      profile: { create: { displayName, visibility: 'PRIVATE' } },
      preference: { create: {} },
      wallet: { create: { balance: 0 } },
    } });
    await tx.securityAuditLog.create({ data: { userId: id, action: 'ADMIN_BOOTSTRAP' } });
  });
  console.log(`Local admin created: ${username}`);
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Bootstrap failed');
  process.exitCode = 1;
} finally {
  await db.$disconnect();
}
