-- Test Project hotfix only. Run in the SQL Editor of <your-test-project-ref> after owner review.
-- Repairs PL/pgSQL 42702 and removes the legacy public author-name column grant.
-- Never run against Production or Round 2 without separate authorization.
begin;

create or replace function public.v3_save_creator_profile(p_name text, p_bio text, p_public boolean)
returns table (user_id uuid, creator_name text, bio text, is_public boolean)
language plpgsql volatile security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then raise exception 'AUTH_REQUIRED' using errcode = '42501'; end if;
  if p_name is null or char_length(btrim(p_name)) not between 2 and 80 or position('@' in p_name) > 0
    or p_name ~ '[[:cntrl:]]' or p_bio is null or char_length(p_bio) > 500 or p_bio ~ '[[:cntrl:]]'
    or p_public is null then raise exception 'INVALID_PROFILE' using errcode = '22023'; end if;
  insert into public.v3_creator_profiles as p (user_id, creator_name, bio, is_public)
  values ((select auth.uid()), btrim(p_name), btrim(p_bio), p_public)
  on conflict on constraint v3_creator_profiles_pkey do update set creator_name = excluded.creator_name, bio = excluded.bio,
    is_public = excluded.is_public, updated_at = now();
  return query select p.user_id, p.creator_name, p.bio, p.is_public
    from public.v3_creator_profiles p where p.user_id = (select auth.uid());
end; $$;

revoke select (public_author_name) on public.community_submissions from anon, authenticated;
commit;
