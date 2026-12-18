// Isolated Creator Hub API/RLS suite. Requires separately approved SQL on the test project.
// Reads only Git-ignored scripts/private/community-test.json. Never print credentials or raw errors.
import { readFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { createClient } from '@supabase/supabase-js';

const [configArg, expectedRef, round2Ref, option] = process.argv.slice(2);
const refPattern = /^[a-z0-9]{20}$/;
let passed = 0;
let failed = 0;
const safeCode = error => typeof error?.code === 'string' && /^[A-Z0-9]{5,10}$/.test(error.code) ? error.code : 'unavailable';
const stop = reason => { console.log(`BLOCKED ${reason}`); process.exitCode = 1; };
const denied = result => Boolean(result?.error && (result.error.code === '42501' || result.status === 401 || result.status === 403));
function check(name, ok, error) {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ` CODE=${safeCode(error)}`}`);
  if (ok) passed++; else { failed++; throw new Error('TEST_ABORTED'); }
}
async function verify(name, call, predicate) {
  const result = await call();
  check(name, predicate(result), result?.error);
  return result;
}
const makeClient = (url, key) => createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
function isPublicKey(key) {
  if (typeof key !== 'string') return false;
  if (/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) return true;
  try { return JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString('utf8')).role === 'anon'; }
  catch { return false; }
}

async function main() {
  let productionRef;
  try { productionRef = /export const productionProjectRef = '([a-z0-9]{20})';/.exec(await readFile(new URL('../src/config/supabaseAuth.ts', import.meta.url), 'utf8'))?.[1]; }
  catch { return stop('PRODUCTION_REF_UNAVAILABLE'); }
  if (!productionRef || !configArg || !refPattern.test(expectedRef ?? '') || !refPattern.test(round2Ref ?? '') ||
    expectedRef !== 'testprojectref000000' || round2Ref !== 'roundtwoprojectref00' ||
    expectedRef === productionRef || expectedRef === round2Ref || round2Ref === productionRef ||
    (option && option !== '--check-input' && option !== '--privacy-check')) return stop('PROJECT_ISOLATION_INPUT');
  const path = resolve(configArg);
  if (!path.startsWith(`${resolve('scripts/private')}${sep}`) || !path.endsWith('.json')) return stop('CONFIG_PATH_NOT_PRIVATE');
  let config;
  try { config = JSON.parse(await readFile(path, 'utf8')); }
  catch { return stop('CONFIG_UNAVAILABLE'); }
  let url;
  try { url = new URL(config.url); }
  catch { return stop('TEST_URL_INVALID'); }
  if (url.protocol !== 'https:' || url.hostname !== `${expectedRef}.supabase.co` || url.pathname !== '/' || url.search || url.hash || url.username || url.password || url.port)
    return stop('PROJECT_REF_MISMATCH');
  if (!isPublicKey(config.publishableKey) || !['memberA', 'memberB', 'admin'].every(role =>
    typeof config.accounts?.[role]?.email === 'string' && typeof config.accounts?.[role]?.password === 'string' &&
    config.accounts[role].email && config.accounts[role].password)) return stop('TEST_ACCOUNTS_OR_KEY_INVALID');
  console.log('PROJECT_ISOLATION=PASS');
  if (option === '--check-input') return;

  const guest = makeClient(url.origin, config.publishableKey);
  const a = makeClient(url.origin, config.publishableKey);
  const b = makeClient(url.origin, config.publishableKey);
  const admin = makeClient(url.origin, config.publishableKey);
  const ids = [];
  for (const [role, session] of [['memberA', a], ['memberB', b], ['admin', admin]]) {
    const { data, error } = await session.auth.signInWithPassword(config.accounts[role]);
    if (error || !data.user?.id || !data.session?.access_token) return stop(`AUTH_${role.toUpperCase()}_${safeCode(error)}`);
    ids.push(data.user.id);
  }
  if (new Set(ids).size !== 3) return stop('AUTH_USERS_NOT_DISTINCT');
  const allow = await admin.rpc('community_is_admin');
  if (allow.error || allow.data !== true) return stop(`ADMIN_ALLOWLIST_NOT_READY CODE=${safeCode(allow.error)}`);
  const migration = await guest.rpc('v3_public_creators');
  if (migration.error) return stop(`CREATOR_MIGRATION_NOT_READY CODE=${safeCode(migration.error)}`);
  if (option === '--privacy-check') {
    const ownProfile = await a.rpc('v3_my_creator_profile');
    if (ownProfile.error || ownProfile.data?.[0]?.is_public === true) return stop('PRIVATE_PROFILE_SAMPLE_NOT_READY');
    const approvedRows = await admin.rpc('community_admin_submissions', { p_status: 'approved' });
    if (approvedRows.error) return stop(`APPROVED_SAMPLE_UNAVAILABLE CODE=${safeCode(approvedRows.error)}`);
    const sample = approvedRows.data.find(row => row.owner_user_id === ids[0] && typeof row.public_author_name === 'string');
    if (!sample) return stop('NAMED_APPROVED_SAMPLE_UNAVAILABLE');
    const publicRow = await guest.from('community_submissions').select('public_author_name').eq('id', sample.id).maybeSingle();
    const exposed = !publicRow.error && typeof publicRow.data?.public_author_name === 'string';
    console.log(`PRIVATE_PROFILE_PUBLIC_AUTHOR_EXPOSED=${exposed ? 'YES' : denied(publicRow) ? 'NO' : 'INCONCLUSIVE'} CODE=${safeCode(publicRow.error)}`);
    if (exposed || !denied(publicRow)) process.exitCode = 1;
    return;
  }
  const approved = await guest.from('community_submissions').select('id').eq('status', 'approved').limit(1);
  if (approved.error || !approved.data?.length) return stop('APPROVED_TEST_SUBMISSION_REQUIRED');
  const submissionId = approved.data[0].id;
  console.log('AUTH_AND_MIGRATION_PREFLIGHT=PASS');

  await verify('guest cannot read profile table', () => guest.from('v3_creator_profiles').select('*'), denied);
  await verify('guest cannot save profile', () => guest.rpc('v3_save_creator_profile', { p_name: 'Guest', p_bio: '', p_public: true }), denied);
  await verify('guest cannot read private profile RPC', () => guest.rpc('v3_my_creator_profile'), denied);
  await verify('guest cannot follow', () => guest.rpc('v3_set_follow', { p_creator: ids[0], p_follow: true }), denied);
  await verify('guest cannot like', () => guest.rpc('v3_set_submission_like', { p_submission: submissionId, p_like: true }), denied);
  await verify('guest cannot comment', () => guest.rpc('v3_add_comment', { p_submission: submissionId, p_body: 'Guest test' }), denied);
  await verify('guest cannot report', () => guest.rpc('v3_report_content', { p_type: 'submission', p_target: submissionId, p_reason: 'spam', p_description: '' }), denied);
  await verify('guest cannot read reports', () => guest.rpc('v3_admin_reports', { p_status: 'open' }), denied);

  await verify('A saves opted-in creator profile', () => a.rpc('v3_save_creator_profile', { p_name: 'Creator A QA', p_bio: 'Public test creator', p_public: true }), r => !r.error && r.data?.[0]?.user_id === ids[0]);
  await verify('B saves private creator profile', () => b.rpc('v3_save_creator_profile', { p_name: 'Creator B QA', p_bio: 'Private test creator', p_public: false }), r => !r.error && r.data?.[0]?.is_public === false);
  await verify('A sees own profile only', () => a.rpc('v3_my_creator_profile'), r => !r.error && r.data?.length === 1 && r.data[0].user_id === ids[0]);
  await verify('B cannot edit A profile directly', () => b.from('v3_creator_profiles').update({ creator_name: 'Forged' }).eq('user_id', ids[0]), denied);
  await verify('guest sees A but not private B', () => guest.rpc('v3_public_creators'), r => !r.error && r.data.some(p => p.user_id === ids[0]) && !r.data.some(p => p.user_id === ids[1]));
  await verify('guest cannot read B approved ideas through private profile', () => guest.rpc('v3_public_creator_submissions', { p_creator: ids[1] }), r => !r.error && r.data.length === 0);
  await verify('B cannot follow own profile', () => b.rpc('v3_set_follow', { p_creator: ids[1], p_follow: true }), denied);
  await verify('B follows A', () => b.rpc('v3_set_follow', { p_creator: ids[0], p_follow: true }), r => !r.error);
  await verify('duplicate follow is idempotent', () => b.rpc('v3_set_follow', { p_creator: ids[0], p_follow: true }), r => !r.error);
  await verify('B following list contains A', () => b.rpc('v3_my_following'), r => !r.error && r.data.some(p => p.user_id === ids[0]));
  await verify('A follower count is real', () => guest.rpc('v3_public_creators'), r => !r.error && r.data.find(p => p.user_id === ids[0])?.follower_count >= 1);
  await verify('A makes profile private', () => a.rpc('v3_save_creator_profile', { p_name: 'Creator A QA', p_bio: 'Public test creator', p_public: false }), r => !r.error && r.data?.[0]?.is_public === false);
  await verify('guest no longer sees private A', () => guest.rpc('v3_public_creators'), r => !r.error && !r.data.some(p => p.user_id === ids[0]));
  const approvedForPrivacy = await admin.rpc('community_admin_submissions', { p_status: 'approved' });
  check('Admin can locate named approved test idea', !approvedForPrivacy.error && approvedForPrivacy.data.some(row => row.owner_user_id === ids[0] && typeof row.public_author_name === 'string'), approvedForPrivacy.error);
  const privacyId = approvedForPrivacy.data.find(row => row.owner_user_id === ids[0] && typeof row.public_author_name === 'string').id;
  await verify('legacy public API denies private creator name', () => guest.from('community_submissions').select('public_author_name').eq('id', privacyId), denied);
  await verify('approved idea stays readable without private name', () => guest.from('community_submissions').select('id,name,market,description,concept,status').eq('id', privacyId), r => !r.error && r.data?.length === 1);
  await verify('public extras show generic private creator', () => guest.rpc('v3_public_submission_extras'), r => !r.error && r.data.find(x => x.submission_id === privacyId)?.creator_id === null && r.data.find(x => x.submission_id === privacyId)?.creator_name === 'Community Creator');
  await verify('B cannot newly follow private A', () => b.rpc('v3_set_follow', { p_creator: ids[0], p_follow: true }), denied);
  await verify('B can unfollow private A', () => b.rpc('v3_set_follow', { p_creator: ids[0], p_follow: false }), r => !r.error);
  await verify('A restores public profile', () => a.rpc('v3_save_creator_profile', { p_name: 'Creator A QA', p_bio: 'Public test creator', p_public: true }), r => !r.error && r.data?.[0]?.is_public === true);
  await verify('B cannot follow private profile', () => a.rpc('v3_set_follow', { p_creator: ids[1], p_follow: true }), denied);

  await verify('B likes approved idea', () => b.rpc('v3_set_submission_like', { p_submission: submissionId, p_like: true }), r => !r.error);
  await verify('duplicate like is idempotent', () => b.rpc('v3_set_submission_like', { p_submission: submissionId, p_like: true }), r => !r.error);
  await verify('B sees own like', () => b.rpc('v3_public_submission_extras'), r => !r.error && r.data.find(x => x.submission_id === submissionId)?.liked_by_me === true);
  await verify('guest sees real like count without private identity', () => guest.rpc('v3_public_submission_extras'), r => !r.error && r.data.find(x => x.submission_id === submissionId)?.like_count >= 1 && r.data.find(x => x.submission_id === submissionId)?.liked_by_me === false);
  await verify('B unlikes approved idea', () => b.rpc('v3_set_submission_like', { p_submission: submissionId, p_like: false }), r => !r.error);
  await verify('B cannot insert like directly', () => b.from('v3_submission_likes').insert({ submission_id: submissionId, user_id: ids[1] }), denied);

  const comment = await verify('A comments on approved idea', () => a.rpc('v3_add_comment', { p_submission: submissionId, p_body: 'A real test comment for moderation.' }), r => !r.error && typeof r.data === 'string');
  const commentId = comment.data;
  await verify('A cannot spam another comment immediately', () => a.rpc('v3_add_comment', { p_submission: submissionId, p_body: 'Repeated comment.' }), r => Boolean(r.error && r.error.code === 'P0001'));
  await verify('guest reads public comment without email', () => guest.rpc('v3_public_comments', { p_submission: submissionId }), r => !r.error && r.data.some(c => c.id === commentId && !('author_user_id' in c) && !('email' in c)));
  await verify('B cannot delete A comment', () => b.rpc('v3_delete_comment', { p_comment: commentId }), denied);
  await verify('member cannot hide comment directly', () => b.from('v3_submission_comments').update({ is_hidden: true }).eq('id', commentId), denied);
  await verify('B reports A comment', () => b.rpc('v3_report_content', { p_type: 'comment', p_target: commentId, p_reason: 'spam', p_description: 'Isolated test report' }), r => !r.error && typeof r.data === 'string');
  await verify('duplicate open report is denied', () => b.rpc('v3_report_content', { p_type: 'comment', p_target: commentId, p_reason: 'spam', p_description: '' }), r => Boolean(r.error && r.error.code === '23505'));
  await verify('member cannot read report queue', () => b.rpc('v3_admin_reports', { p_status: 'open' }), denied);
  await verify('member cannot resolve report', () => b.rpc('v3_resolve_report', { p_report: '00000000-0000-4000-8000-000000000000', p_action: 'resolved', p_note: 'Not authorized to moderate', p_hide_comment: false }), denied);
  await verify('report table inaccessible directly', () => guest.from('v3_content_reports').select('*'), denied);
  const queue = await verify('Admin reads open report', () => admin.rpc('v3_admin_reports', { p_status: 'open' }), r => !r.error && r.data.some(x => x.target_id === commentId && x.target_type === 'comment'));
  const reportId = queue.data.find(x => x.target_id === commentId && x.target_type === 'comment').id;
  await verify('Admin resolves and hides comment', () => admin.rpc('v3_resolve_report', { p_report: reportId, p_action: 'resolved', p_note: 'Test moderation hides this comment.', p_hide_comment: true }), r => !r.error);
  await verify('hidden comment no longer public', () => guest.rpc('v3_public_comments', { p_submission: submissionId }), r => !r.error && !r.data.some(c => c.id === commentId));
  await verify('A deletes own comment', () => a.rpc('v3_delete_comment', { p_comment: commentId }), r => !r.error);
  await verify('resolved report cannot be changed twice', () => admin.rpc('v3_resolve_report', { p_report: reportId, p_action: 'dismissed', p_note: 'Second decision must fail.', p_hide_comment: false }), denied);
  await verify('A reports approved submission', () => a.rpc('v3_report_content', { p_type: 'submission', p_target: submissionId, p_reason: 'other', p_description: 'Isolated test' }), r => !r.error && typeof r.data === 'string');
  const secondQueue = await admin.rpc('v3_admin_reports', { p_status: 'open' });
  check('Admin sees submission report', !secondQueue.error && secondQueue.data.some(x => x.target_id === submissionId && x.target_type === 'submission'), secondQueue.error);
  const secondId = secondQueue.data.find(x => x.target_id === submissionId && x.target_type === 'submission').id;
  await verify('Admin dismisses submission report', () => admin.rpc('v3_resolve_report', { p_report: secondId, p_action: 'dismissed', p_note: 'No action needed on this test.', p_hide_comment: false }), r => !r.error);
  await verify('approved submission remains public', () => guest.from('community_submissions').select('id').eq('id', submissionId), r => !r.error && r.data?.length === 1);
  await verify('A likes before account switch', () => a.rpc('v3_set_submission_like', { p_submission: submissionId, p_like: true }), r => !r.error);
  await verify('A sees own like before account switch', () => a.rpc('v3_public_submission_extras'), r => !r.error && r.data.find(x => x.submission_id === submissionId)?.liked_by_me === true);
  const logout = await a.auth.signOut();
  check('A signs out', !logout.error, logout.error);
  await verify('signed-out member cannot read private profile', () => a.rpc('v3_my_creator_profile'), denied);
  await verify('signed-out client sees no like identity', () => a.rpc('v3_public_submission_extras'), r => !r.error && r.data.find(x => x.submission_id === submissionId)?.liked_by_me === false);
  const switchAccount = await a.auth.signInWithPassword(config.accounts.memberB);
  check('client switches to B', !switchAccount.error && switchAccount.data.user?.id === ids[1], switchAccount.error);
  await verify('switched client reads only B profile', () => a.rpc('v3_my_creator_profile'), r => !r.error && r.data.length === 1 && r.data[0].user_id === ids[1]);
  await verify('switched client does not inherit A like', () => a.rpc('v3_public_submission_extras'), r => !r.error && r.data.find(x => x.submission_id === submissionId)?.liked_by_me === false);
  console.log(`TOTAL_PASS=${passed} TOTAL_FAIL=${failed}`);
}

main().catch(() => { console.log(`TOTAL_PASS=${passed} TOTAL_FAIL=${failed}`); stop('TEST_ABORTED'); });
