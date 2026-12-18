-- REVIEW ONLY. Do not run against production until RLS/RPC tests pass in an isolated Supabase project.
-- New objects only. Existing catalog, auth, wishlist and Round 2 tables are untouched.
-- Run as the Supabase SQL Editor owner role. Keep all functions owned by a trusted DB role.
begin;

create table public.community_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  granted_at timestamptz not null default now()
);
alter table public.community_admins enable row level security;
revoke all on public.community_admins from public, anon, authenticated;
-- No client policy or table grant: the owner manually inserts approved Auth user IDs in SQL Editor.

create table public.community_submissions (
  id uuid primary key,
  owner_user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 100 and name !~ '[[:cntrl:]]'),
  market text not null check (market in ('future', 'historical', 'fantasy', 'space')),
  description text not null default '' check (char_length(description) <= 500),
  concept text not null default '' check (char_length(concept) <= 5000),
  public_author_name text check (
    public_author_name is null or
    (char_length(btrim(public_author_name)) between 2 and 80 and position('@' in public_author_name) = 0 and public_author_name !~ '[[:cntrl:]]')
  ),
  status text not null default 'draft' check (status in ('draft', 'pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  submitted_at timestamptz,
  reviewed_at timestamptz,
  reviewer_user_id uuid references auth.users(id) on delete set null,
  review_feedback text,
  constraint community_review_state check (
    (status = 'draft' and submitted_at is null and reviewed_at is null and reviewer_user_id is null and review_feedback is null) or
    (status = 'pending' and submitted_at is not null and reviewed_at is null and reviewer_user_id is null and review_feedback is null) or
    (status = 'approved' and submitted_at is not null and reviewed_at is not null and reviewer_user_id is not null and review_feedback is null) or
    (status = 'rejected' and submitted_at is not null and reviewed_at is not null and reviewer_user_id is not null and review_feedback is not null and char_length(btrim(review_feedback)) between 10 and 1000)
  )
);
create index community_submissions_owner_idx on public.community_submissions(owner_user_id, created_at desc);
create index community_submissions_status_idx on public.community_submissions(status, reviewed_at desc);
alter table public.community_submissions enable row level security;
revoke all on public.community_submissions from public, anon, authenticated;
-- Public column grant deliberately excludes owner ID, reviewer ID and private feedback.
grant select (id, name, market, description, concept, public_author_name, status, created_at, submitted_at, reviewed_at)
  on public.community_submissions to anon, authenticated;
create policy community_public_approved on public.community_submissions
  for select to anon, authenticated using (status = 'approved');
-- No direct INSERT/UPDATE/DELETE grants or policies. All writes use narrowly scoped RPCs.

create function public.community_is_admin() returns boolean
language sql stable security definer set search_path = ''
as $$
  select (select auth.uid()) is not null and exists (
    select 1 from public.community_admins where user_id = (select auth.uid())
  );
$$;

create function public.community_my_submissions() returns setof public.community_submissions
language plpgsql stable security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is null then raise exception 'AUTH_REQUIRED' using errcode = '42501'; end if;
  return query select s.* from public.community_submissions s
    where s.owner_user_id = (select auth.uid()) order by s.updated_at desc;
end;
$$;

create function public.community_save_draft(
  p_id uuid, p_name text, p_market text, p_description text, p_concept text, p_public_author_name text
) returns public.community_submissions
language plpgsql volatile security definer set search_path = ''
as $$
declare saved public.community_submissions;
begin
  if (select auth.uid()) is null then raise exception 'AUTH_REQUIRED' using errcode = '42501'; end if;
  if p_id is null or char_length(btrim(coalesce(p_name, ''))) not between 1 and 100
    or p_market is null or p_market not in ('future', 'historical', 'fantasy', 'space')
    or p_description is null or char_length(p_description) > 500
    or p_concept is null or char_length(p_concept) > 5000
    or (p_public_author_name is not null and
      (char_length(btrim(p_public_author_name)) not between 2 and 80 or position('@' in p_public_author_name) > 0))
  then raise exception 'INVALID_DRAFT' using errcode = '22023'; end if;

  insert into public.community_submissions as s
    (id, owner_user_id, name, market, description, concept, public_author_name)
  values (p_id, (select auth.uid()), btrim(p_name), p_market, btrim(p_description), btrim(p_concept), nullif(btrim(p_public_author_name), ''))
  on conflict (id) do update set
    name = excluded.name, market = excluded.market, description = excluded.description,
    concept = excluded.concept, public_author_name = excluded.public_author_name, updated_at = now()
  where s.owner_user_id = (select auth.uid()) and s.status = 'draft'
  returning * into saved;
  if saved.id is null then raise exception 'DRAFT_NOT_EDITABLE' using errcode = '42501'; end if;
  return saved;
end;
$$;

create function public.community_delete_draft(p_id uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is null then raise exception 'AUTH_REQUIRED' using errcode = '42501'; end if;
  delete from public.community_submissions
    where id = p_id and owner_user_id = (select auth.uid()) and status = 'draft';
  if not found then raise exception 'DRAFT_NOT_EDITABLE' using errcode = '42501'; end if;
end;
$$;

create function public.community_submit_draft(p_id uuid) returns public.community_submissions
language plpgsql volatile security definer set search_path = ''
as $$
declare submitted public.community_submissions;
begin
  if (select auth.uid()) is null then raise exception 'AUTH_REQUIRED' using errcode = '42501'; end if;
  update public.community_submissions s set status = 'pending', submitted_at = now(), updated_at = now()
    where s.id = p_id and s.owner_user_id = (select auth.uid()) and s.status = 'draft'
      and char_length(btrim(s.name)) between 3 and 100
      and char_length(btrim(s.description)) between 20 and 500
      and char_length(btrim(s.concept)) between 50 and 5000
    returning * into submitted;
  if submitted.id is null then raise exception 'DRAFT_NOT_SUBMITTABLE' using errcode = '22023'; end if;
  return submitted;
end;
$$;

create function public.community_admin_submissions(p_status text default 'pending')
returns setof public.community_submissions
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.community_is_admin() then raise exception 'ADMIN_REQUIRED' using errcode = '42501'; end if;
  if p_status is not null and p_status not in ('pending', 'approved', 'rejected')
    then raise exception 'INVALID_STATUS' using errcode = '22023'; end if;
  return query select s.* from public.community_submissions s
    where s.status in ('pending', 'approved', 'rejected') and (p_status is null or s.status = p_status)
    order by s.updated_at desc;
end;
$$;

create function public.community_moderate(p_id uuid, p_action text, p_feedback text default null)
returns public.community_submissions
language plpgsql volatile security definer set search_path = ''
as $$
declare reviewed public.community_submissions;
begin
  if not public.community_is_admin() then raise exception 'ADMIN_REQUIRED' using errcode = '42501'; end if;
  if p_action is null or p_action not in ('approved', 'rejected') or
    (p_action = 'rejected' and char_length(btrim(coalesce(p_feedback, ''))) not between 10 and 1000)
    then raise exception 'INVALID_REVIEW' using errcode = '22023'; end if;
  update public.community_submissions s set
    status = p_action, review_feedback = case when p_action = 'rejected' then btrim(p_feedback) else null end,
    reviewer_user_id = (select auth.uid()), reviewed_at = now(), updated_at = now()
    where s.id = p_id and s.status = 'pending' and s.owner_user_id <> (select auth.uid())
    returning * into reviewed;
  if reviewed.id is null then raise exception 'SUBMISSION_NOT_PENDING' using errcode = '42501'; end if;
  return reviewed;
end;
$$;

revoke all on function public.community_is_admin() from public, anon, authenticated;
revoke all on function public.community_my_submissions() from public, anon, authenticated;
revoke all on function public.community_save_draft(uuid, text, text, text, text, text) from public, anon, authenticated;
revoke all on function public.community_delete_draft(uuid) from public, anon, authenticated;
revoke all on function public.community_submit_draft(uuid) from public, anon, authenticated;
revoke all on function public.community_admin_submissions(text) from public, anon, authenticated;
revoke all on function public.community_moderate(uuid, text, text) from public, anon, authenticated;
grant execute on function public.community_is_admin() to authenticated;
grant execute on function public.community_my_submissions() to authenticated;
grant execute on function public.community_save_draft(uuid, text, text, text, text, text) to authenticated;
grant execute on function public.community_delete_draft(uuid) to authenticated;
grant execute on function public.community_submit_draft(uuid) to authenticated;
grant execute on function public.community_admin_submissions(text) to authenticated;
grant execute on function public.community_moderate(uuid, text, text) to authenticated;
commit;
