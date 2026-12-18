import { describe, expect, it } from 'vitest';
import sql from '../../../docs/OVL111_V3_CREATOR_HUB.sql?raw';

// Static boundary checks. Effective RLS/RPC behavior needs the isolated Supabase test project.
describe('Creator Hub migration boundaries', () => {
  it('adds only namespaced tables and does not change the official catalog', () => {
    expect(sql.match(/create table public\.v3_/g)).toHaveLength(5);
    expect(sql.match(/enable row level security/g)).toHaveLength(5);
    expect(sql).not.toMatch(/\b(drop|truncate|alter table public\.community_submissions|alter table public\.community_admins)\b/i);
    expect(sql).not.toMatch(/\b(insert|update|delete)\s+(into\s+|from\s+)?public\.(products?|wallet|wishlist)\b/i);
  });

  it('keeps new tables inaccessible directly and uses trusted checks for sensitive actions', () => {
    expect(sql).toMatch(/revoke all on public\.v3_creator_profiles, public\.v3_creator_follows/);
    expect(sql).not.toMatch(/grant (select|insert|update|delete|all) on public\.v3_/i);
    expect(sql.match(/security definer set search_path = ''/g)).toHaveLength(14);
    expect(sql).toMatch(/if not public\.community_is_admin\(\)/);
    expect(sql).toMatch(/where id = p_comment and author_user_id = \(select auth\.uid\(\)\)/);
    expect(sql).not.toMatch(/user_metadata|service_role|email\s+text/i);
  });

  it('enforces opt-in public identities and uniqueness at the database', () => {
    expect(sql).toMatch(/revoke select \(public_author_name\) on public\.community_submissions from anon, authenticated/);
    expect(sql).toMatch(/on conflict on constraint v3_creator_profiles_pkey do update/);
    expect(sql).toMatch(/where p\.is_public = true/);
    expect(sql).toMatch(/when p\.is_public then p\.creator_name else 'Community Creator'/);
    expect(sql).toMatch(/primary key \(follower_id, creator_id\)/);
    expect(sql).toMatch(/primary key \(user_id, submission_id\)/);
    expect(sql).toMatch(/where status = 'open';/);
    expect(sql).toMatch(/s\.status = 'approved'/);
  });
});
