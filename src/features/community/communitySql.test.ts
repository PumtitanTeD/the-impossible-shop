import { describe, expect, it } from 'vitest';
import sql from '../../../docs/OVL111_V3_COMMUNITY.sql?raw';

// Static migration checks only. They do not replace an isolated Supabase RLS test.

describe('community migration security boundaries', () => {
  it('adds only isolated community tables with row security and an empty admin allowlist', () => {
    expect(sql).toMatch(/create table public\.community_admins/);
    expect(sql).toMatch(/create table public\.community_submissions/);
    expect(sql.match(/enable row level security/g)).toHaveLength(2);
    expect(sql).not.toMatch(/insert into public\.community_admins/i);
  });

  it('limits public reads to approved rows and excludes private columns', () => {
    expect(sql).toMatch(/for select to anon, authenticated using \(status = 'approved'\)/);
    const grant = sql.match(/grant select \(([^)]+)\)\s+on public\.community_submissions to anon, authenticated;/)?.[1] ?? '';
    expect(grant).toContain('public_author_name');
    expect(grant).not.toMatch(/owner_user_id|review_feedback|reviewer_user_id/);
  });

  it('denies direct client writes, limits RPC execution and checks owner/admin at the database', () => {
    expect(sql).toMatch(/revoke all on public\.community_admins from public, anon, authenticated/);
    expect(sql).toMatch(/revoke all on public\.community_submissions from public, anon, authenticated/);
    expect(sql).not.toMatch(/grant (insert|update|delete|all)(\s+privileges)? on public\.community_submissions to (public|anon|authenticated)/i);
    expect(sql).not.toMatch(/grant select on public\.community_submissions to (public|anon|authenticated)/i);
    expect(sql).not.toMatch(/grant (insert|update|delete|select|all)(\s+privileges)? on public\.community_admins to (public|anon|authenticated)/i);
    expect(sql.match(/security definer set search_path = ''/g)).toHaveLength(7);
    expect(sql).toMatch(/where s\.owner_user_id = \(select auth\.uid\(\)\)/);
    expect(sql).toMatch(/if not public\.community_is_admin\(\)/);
    expect(sql).toMatch(/s\.owner_user_id <> \(select auth\.uid\(\)\)/);
    expect(sql.match(/revoke all on function public\.community_[^;]+ from public, anon, authenticated;/g)).toHaveLength(7);
    expect(sql.match(/grant execute on function/g)).toHaveLength(7);
    expect(sql.match(/grant execute on function public\.community_[^;]+ to authenticated;/g)).toHaveLength(7);
    expect(sql).not.toMatch(/user_metadata|app_metadata|request\.jwt\.claim/i);
    expect(sql).not.toMatch(/grant execute on function public\.community_[^;]+ to (anon|public)/i);
  });

  it('keeps ownership and review fields server-controlled and excludes public email fields', () => {
    expect(sql).toMatch(/values \(p_id, \(select auth\.uid\(\)\),/);
    expect(sql).toMatch(/where s\.owner_user_id = \(select auth\.uid\(\)\) and s\.status = 'draft'/);
    expect(sql).toMatch(/where s\.id = p_id and s\.owner_user_id = \(select auth\.uid\(\)\) and s\.status = 'draft'/);
    expect(sql).toMatch(/where s\.id = p_id and s\.status = 'pending' and s\.owner_user_id <> \(select auth\.uid\(\)\)/);
    expect(sql).toMatch(/reviewer_user_id = \(select auth\.uid\(\)\)/);
    expect(sql).not.toMatch(/email\s+(text|varchar)/i);
  });
});
