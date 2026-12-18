// Isolated Supabase Community verification. Never run against V3 Production or Round 2.
// Credentials belong only in scripts/private/community-test.json (Git-ignored).
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { resolve, sep } from 'node:path';
import { createClient } from '@supabase/supabase-js';

const privateRoot = resolve('scripts/private');
const [configArg, expectedRef, round2Ref, option] = process.argv.slice(2);
const refPattern = /^[a-z0-9]{20}$/;
const tests = { passed: 0, failed: 0 };

function stop(reason) {
  console.log(`BLOCKED ${reason}`);
  process.exitCode = 1;
}

function safeCode(error) {
  return typeof error?.code === 'string' && /^[A-Z0-9]{5,10}$/.test(error.code)
    ? error.code : 'unavailable';
}

function record(name, passed, error) {
  tests[passed ? 'passed' : 'failed'] += 1;
  console.log(`${passed ? 'PASS' : 'FAIL'} ${name}${passed ? '' : ` CODE=${safeCode(error)}`}`);
  return passed;
}

function denied(result) {
  return Boolean(result?.error &&
    (result.error.code === '42501' || result.status === 401 || result.status === 403));
}

async function verify(name, call, predicate) {
  let result;
  try {
    result = await call();
  } catch (error) {
    record(name, false, error);
    throw new Error('TEST_ABORTED');
  }
  const passed = record(name, predicate(result), result?.error);
  if (!passed) throw new Error('TEST_ABORTED');
  return true;
}

function client(url, key) {
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

function isPublicKey(key) {
  if (typeof key !== 'string') return false;
  if (/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) return true;
  const parts = key.split('.');
  if (parts.length !== 3) return false;
  try {
    const claims = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    return claims.role === 'anon';
  } catch { return false; }
}

function draft(id, name) {
  return {
    p_id: id, p_name: name, p_market: 'fantasy',
    p_description: 'Isolated Community security test description.',
    p_concept: 'This test concept is long enough to pass the submission gate in the isolated test project.',
    p_public_author_name: 'QA Creator',
  };
}

async function main() {
  let productionRef;
  try {
    const source = await readFile(new URL('../src/config/supabaseAuth.ts', import.meta.url), 'utf8');
    productionRef = /export const productionProjectRef = '([a-z0-9]{20})';/.exec(source)?.[1];
  } catch { return stop('PRODUCTION_REF_UNAVAILABLE'); }
  if (!productionRef) return stop('PRODUCTION_REF_UNAVAILABLE');
  if (!configArg || !refPattern.test(expectedRef ?? '') || !refPattern.test(round2Ref ?? '') ||
      expectedRef === productionRef || expectedRef === round2Ref || round2Ref === productionRef ||
      (option && option !== '--check-input' && option !== '--auth-only')) return stop('PROJECT_ISOLATION_INPUT');

  const configPath = resolve(configArg);
  if (!configPath.startsWith(`${privateRoot}${sep}`) || !configPath.endsWith('.json')) {
    return stop('CONFIG_PATH_MUST_BE_GIT_IGNORED');
  }
  let config;
  try { config = JSON.parse(await readFile(configPath, 'utf8')); }
  catch { return stop('CONFIG_UNAVAILABLE'); }

  let url;
  try { url = new URL(config.url); }
  catch { return stop('INVALID_TEST_URL'); }
  if (url.protocol !== 'https:' || url.hostname !== `${expectedRef}.supabase.co` ||
      url.pathname !== '/' || url.search || url.hash || url.username || url.password || url.port) {
    return stop('PROJECT_REF_MISMATCH');
  }
  const key = config.publishableKey;
  if (!isPublicKey(key)) {
    return stop('PUBLIC_ANON_KEY_REQUIRED');
  }
  for (const role of ['memberA', 'memberB', 'admin']) {
    if (typeof config.accounts?.[role]?.email !== 'string' ||
        typeof config.accounts?.[role]?.password !== 'string' ||
        !config.accounts[role].email || !config.accounts[role].password) {
      return stop('TEST_ACCOUNTS_INCOMPLETE');
    }
  }
  if (new Set(['memberA', 'memberB', 'admin'].map(role => config.accounts[role].email.toLowerCase())).size !== 3) {
    return stop('TEST_ACCOUNTS_NOT_DISTINCT');
  }
  console.log('PROJECT_ISOLATION=PASS');
  if (option === '--check-input') return;

  const guest = client(url.origin, key);
  const a = client(url.origin, key);
  const b = client(url.origin, key);
  const admin = client(url.origin, key);
  const users = [];
  for (const [role, session] of [['memberA', a], ['memberB', b], ['admin', admin]]) {
    try {
      const { data, error } = await session.auth.signInWithPassword(config.accounts[role]);
      if (error || !data.user?.id || !data.session?.access_token) return stop(`AUTH_${role.toUpperCase()}_${safeCode(error)}`);
      users.push(data.user.id);
    } catch (error) { return stop(`AUTH_${role.toUpperCase()}_${safeCode(error)}`); }
  }
  if (new Set(users).size !== 3) return stop('AUTH_USERS_NOT_DISTINCT');
  if (option === '--auth-only') { console.log('AUTH_LOGIN=PASS'); return; }

  const adminReady = await admin.rpc('community_is_admin');
  const memberAReady = await a.rpc('community_is_admin');
  const memberBReady = await b.rpc('community_is_admin');
  if (adminReady.error || memberAReady.error || memberBReady.error ||
      adminReady.data !== true || memberAReady.data !== false || memberBReady.data !== false) {
    const adminPrivateAccess = await admin.rpc('community_my_submissions');
    console.log(`ADMIN_AUTHENTICATED_RPC=${adminPrivateAccess.error ? 'FAIL' : 'PASS'} CODE=${safeCode(adminPrivateAccess.error)}`);
    for (const [role, result] of [['ADMIN', adminReady], ['MEMBER_A', memberAReady], ['MEMBER_B', memberBReady]]) {
      const state = result.error ? 'ERROR' : result.data === true ? 'TRUE' : result.data === false ? 'FALSE' : 'UNAVAILABLE';
      console.log(`ADMIN_PREFLIGHT_${role}=${state} CODE=${safeCode(result.error)}`);
    }
    return stop(`MIGRATION_OR_ADMIN_ALLOWLIST_NOT_READY CODE=${safeCode(adminReady.error ?? memberAReady.error ?? memberBReady.error)}`);
  }
  console.log('AUTH_AND_ADMIN_ALLOWLIST=PASS');

  const aId = randomUUID();
  const bId = randomUUID();
  const deleteId = randomUUID();
  const idTag = aId.slice(0, 8);
  const publicColumns = 'id,name,market,description,concept,status,created_at,submitted_at,reviewed_at';

  await verify('guest cannot read private columns', () => guest.from('community_submissions').select('*').limit(1), denied);
  await verify('guest cannot save draft RPC', () => guest.rpc('community_save_draft', draft(randomUUID(), 'Guest QA Draft')), denied);
  await verify('guest cannot read own submissions RPC', () => guest.rpc('community_my_submissions'), denied);
  await verify('guest cannot delete draft RPC', () => guest.rpc('community_delete_draft', { p_id: randomUUID() }), denied);
  await verify('guest cannot submit draft RPC', () => guest.rpc('community_submit_draft', { p_id: randomUUID() }), denied);
  await verify('guest cannot use admin RPC', () => guest.rpc('community_admin_submissions'), denied);
  await verify('guest cannot moderate RPC', () => guest.rpc('community_moderate', { p_id: randomUUID(), p_action: 'approved' }), denied);
  await verify('guest cannot call admin check RPC', () => guest.rpc('community_is_admin'), denied);

  const saveA = await a.rpc('community_save_draft', draft(aId, `QA ${idTag} A`));
  if (!record('A creates own draft', !saveA.error && saveA.data?.id === aId && saveA.data?.owner_user_id === users[0], saveA.error)) return stop('FLOW_A_PREREQUISITE');
  await verify('A edits own draft', () => a.rpc('community_save_draft', draft(aId, `QA ${idTag} A edited`)), result => !result.error && result.data?.id === aId && result.data?.name.endsWith('edited'));
  const saveB = await b.rpc('community_save_draft', draft(bId, `QA ${idTag} B`));
  if (!record('B creates own draft', !saveB.error && saveB.data?.id === bId && saveB.data?.owner_user_id === users[1], saveB.error)) return stop('FLOW_B_PREREQUISITE');

  await verify('A sees A draft, not B draft', () => a.rpc('community_my_submissions'), result => !result.error && result.data.some(row => row.id === aId) && !result.data.some(row => row.id === bId));
  await verify('B sees B draft, not A draft', () => b.rpc('community_my_submissions'), result => !result.error && result.data.some(row => row.id === bId) && !result.data.some(row => row.id === aId));
  await verify('A direct SELECT cannot read B private draft', () => a.from('community_submissions').select(publicColumns).eq('id', bId), result => !result.error && result.data?.length === 0);
  await verify('A cannot edit B draft through RPC', () => a.rpc('community_save_draft', draft(bId, 'Unauthorized edit')), denied);
  await verify('B cannot delete A draft through RPC', () => b.rpc('community_delete_draft', { p_id: aId }), denied);
  await verify('A cannot insert forged owner directly', () => a.from('community_submissions').insert({ id: randomUUID(), owner_user_id: users[1], name: 'Forged owner', market: 'fantasy' }), denied);
  await verify('A cannot force approved status directly', () => a.from('community_submissions').update({ status: 'approved' }).eq('id', aId), denied);
  await verify('A cannot change owner directly', () => a.from('community_submissions').update({ owner_user_id: users[1] }).eq('id', aId), denied);
  await verify('A cannot set review fields directly', () => a.from('community_submissions').update({ reviewer_user_id: users[0], review_feedback: 'Forged feedback' }).eq('id', aId), denied);
  await verify('A cannot delete own row directly', () => a.from('community_submissions').delete().eq('id', aId), denied);
  await verify('guest cannot write table directly', () => guest.from('community_submissions').insert({ id: randomUUID(), owner_user_id: users[0], name: 'Guest', market: 'fantasy' }), denied);

  const deleteDraft = await a.rpc('community_save_draft', draft(deleteId, `QA ${idTag} delete`));
  if (record('A creates deletable draft', !deleteDraft.error && deleteDraft.data?.id === deleteId, deleteDraft.error)) {
    await verify('A deletes own draft through RPC', () => a.rpc('community_delete_draft', { p_id: deleteId }), result => !result.error);
  }

  const metadata = await a.auth.updateUser({ data: { community_admin: true, role: 'admin' } });
  if (record('A can edit untrusted metadata', !metadata.error, metadata.error)) {
    await verify('metadata does not confer Admin', () => a.rpc('community_is_admin'), result => !result.error && result.data === false);
  }
  await verify('non-admin cannot read review queue', () => a.rpc('community_admin_submissions'), denied);
  await verify('non-admin cannot moderate', () => a.rpc('community_moderate', { p_id: bId, p_action: 'approved' }), denied);

  const submitA = await a.rpc('community_submit_draft', { p_id: aId });
  if (!record('A submits draft', !submitA.error && submitA.data?.status === 'pending', submitA.error)) return stop('FLOW_A_SUBMIT');
  const submitB = await b.rpc('community_submit_draft', { p_id: bId });
  if (!record('B submits draft', !submitB.error && submitB.data?.status === 'pending', submitB.error)) return stop('FLOW_B_SUBMIT');
  await verify('Admin sees both pending', () => admin.rpc('community_admin_submissions', { p_status: 'pending' }), result => !result.error && result.data.some(row => row.id === aId) && result.data.some(row => row.id === bId));
  await verify('Admin rejection needs a reason', () => admin.rpc('community_moderate', { p_id: bId, p_action: 'rejected', p_feedback: 'short' }), result => Boolean(result.error && result.error.code === '22023'));
  await verify('Admin cannot review own submission', async () => {
    const id = randomUUID();
    const saved = await admin.rpc('community_save_draft', draft(id, `QA ${idTag} admin`));
    if (saved.error) return saved;
    const submitted = await admin.rpc('community_submit_draft', { p_id: id });
    if (submitted.error) return submitted;
    return admin.rpc('community_moderate', { p_id: id, p_action: 'approved' });
  }, denied);
  const approved = await admin.rpc('community_moderate', { p_id: aId, p_action: 'approved' });
  if (!record('Flow A Admin approves', !approved.error && approved.data?.status === 'approved', approved.error)) return stop('FLOW_A_APPROVAL');
  const rejected = await admin.rpc('community_moderate', { p_id: bId, p_action: 'rejected', p_feedback: 'Please expand the story before resubmitting.' });
  if (!record('Flow B Admin rejects with reason', !rejected.error && rejected.data?.status === 'rejected', rejected.error)) return stop('FLOW_B_REJECTION');
  await verify('second moderation cannot change state', () => admin.rpc('community_moderate', { p_id: aId, p_action: 'rejected', p_feedback: 'Second decision should be denied.' }), denied);
  await verify('Guest sees approved A, not rejected B', () => guest.from('community_submissions').select(publicColumns).in('id', [aId, bId]), result => !result.error && result.data?.length === 1 && result.data[0].id === aId && result.data[0].status === 'approved' && !('owner_user_id' in result.data[0]) && !('review_feedback' in result.data[0]));
  await verify('Guest gallery contains approved rows only', () => guest.from('community_submissions').select(publicColumns), result => !result.error && result.data?.every(row => row.status === 'approved'));
  await verify('Guest cannot query private feedback', () => guest.from('community_submissions').select('id,review_feedback').eq('id', bId), denied);
  await verify('B sees rejection feedback', () => b.rpc('community_my_submissions'), result => !result.error && result.data.some(row => row.id === bId && row.status === 'rejected' && row.review_feedback === 'Please expand the story before resubmitting.'));
  await verify('A cannot see B rejection', () => a.rpc('community_my_submissions'), result => !result.error && !result.data.some(row => row.id === bId));

  const signedOut = await a.auth.signOut();
  if (record('A signs out', !signedOut.error, signedOut.error)) {
    await verify('signed-out client cannot read private RPC', () => a.rpc('community_my_submissions'), denied);
    const switched = await a.auth.signInWithPassword(config.accounts.memberB);
    if (record('client switches to B', !switched.error && switched.data?.user?.id === users[1], switched.error)) {
      await verify('switched client sees only B private row', () => a.rpc('community_my_submissions'), result => !result.error && result.data.some(row => row.id === bId) && !result.data.some(row => row.id === aId));
    }
  }

  console.log(`TOTAL_PASS=${tests.passed} TOTAL_FAIL=${tests.failed}`);
  if (tests.failed) process.exitCode = 1;
}

try { await main(); }
catch { console.log('BLOCKED TEST_ABORTED'); console.log(`TOTAL_PASS=${tests.passed} TOTAL_FAIL=${tests.failed}`); process.exitCode = 1; }
