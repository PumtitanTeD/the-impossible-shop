-- Additive V3 Creator Hub migration. REVIEW ONLY: run on the isolated test project after separate owner approval.
-- Requires the existing community_submissions, community_admins and community_is_admin() objects.
-- Do not run on Production without separate migration approval and a collision review.
begin;

-- Legacy Community granted public access to a per-submission pen name. Creator opt-out must
-- revoke that column grant; public pages now resolve opted-in names through v3_public_submission_extras().
revoke select (public_author_name) on public.community_submissions from anon, authenticated;

create table public.v3_creator_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  creator_name text not null check (char_length(btrim(creator_name)) between 2 and 80 and position('@' in creator_name) = 0 and creator_name !~ '[[:cntrl:]]'),
  bio text not null default '' check (char_length(bio) <= 500 and bio !~ '[[:cntrl:]]'),
  is_public boolean not null default false,
  updated_at timestamptz not null default now()
);
create table public.v3_creator_follows (
  follower_id uuid not null references auth.users(id) on delete cascade,
  creator_id uuid not null references public.v3_creator_profiles(user_id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, creator_id),
  check (follower_id <> creator_id)
);
create index v3_creator_follows_creator_idx on public.v3_creator_follows(creator_id);

create table public.v3_submission_likes (
  user_id uuid not null references auth.users(id) on delete cascade,
  submission_id uuid not null references public.community_submissions(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, submission_id)
);
create index v3_submission_likes_submission_idx on public.v3_submission_likes(submission_id);

create table public.v3_submission_comments (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.community_submissions(id) on delete cascade,
  author_user_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 500 and body !~ '[[:cntrl:]]'),
  is_hidden boolean not null default false,
  hidden_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index v3_submission_comments_public_idx on public.v3_submission_comments(submission_id, created_at) where is_hidden = false;
create index v3_submission_comments_author_idx on public.v3_submission_comments(author_user_id, created_at desc);

create table public.v3_content_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_user_id uuid not null references auth.users(id) on delete cascade,
  target_type text not null check (target_type in ('submission', 'comment')),
  target_id uuid not null,
  reason text not null check (reason in ('spam', 'harassment', 'inappropriate', 'other')),
  description text not null default '' check (char_length(description) <= 500 and description !~ '[[:cntrl:]]'),
  status text not null default 'open' check (status in ('open', 'resolved', 'dismissed')),
  resolution_reason text,
  moderator_user_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  constraint v3_report_resolution check (
    (status = 'open' and resolution_reason is null and moderator_user_id is null and resolved_at is null)
    or (status <> 'open' and char_length(btrim(resolution_reason)) between 10 and 500 and moderator_user_id is not null and resolved_at is not null)
  )
);
create unique index v3_content_reports_one_open_idx on public.v3_content_reports(reporter_user_id, target_type, target_id) where status = 'open';
create index v3_content_reports_status_idx on public.v3_content_reports(status, created_at desc);

alter table public.v3_creator_profiles enable row level security;
alter table public.v3_creator_follows enable row level security;
alter table public.v3_submission_likes enable row level security;
alter table public.v3_submission_comments enable row level security;
alter table public.v3_content_reports enable row level security;
revoke all on public.v3_creator_profiles, public.v3_creator_follows, public.v3_submission_likes,
  public.v3_submission_comments, public.v3_content_reports from public, anon, authenticated;
-- No direct table grants or policies. Narrow SECURITY DEFINER functions below enforce every read and write.

create function public.v3_my_creator_profile()
returns table (user_id uuid, creator_name text, bio text, is_public boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then raise exception 'AUTH_REQUIRED' using errcode = '42501'; end if;
  return query select p.user_id, p.creator_name, p.bio, p.is_public
    from public.v3_creator_profiles p where p.user_id = (select auth.uid());
end; $$;

create function public.v3_save_creator_profile(p_name text, p_bio text, p_public boolean)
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

create function public.v3_public_creators()
returns table (user_id uuid, creator_name text, bio text, approved_count bigint, follower_count bigint)
language sql stable security definer set search_path = '' as $$
  select p.user_id, p.creator_name, p.bio,
    (select count(*) from public.community_submissions s where s.owner_user_id = p.user_id and s.status = 'approved'),
    (select count(*) from public.v3_creator_follows f where f.creator_id = p.user_id)
  from public.v3_creator_profiles p where p.is_public = true order by p.updated_at desc;
$$;

create function public.v3_public_creator_submissions(p_creator uuid)
returns table (id uuid, name text, market text, description text, concept text, reviewed_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select s.id, s.name, s.market, s.description, s.concept, s.reviewed_at
  from public.community_submissions s join public.v3_creator_profiles p on p.user_id = s.owner_user_id
  where p.user_id = p_creator and p.is_public = true and s.status = 'approved'
  order by s.reviewed_at desc;
$$;

create function public.v3_my_following()
returns table (user_id uuid, creator_name text, bio text, approved_count bigint, follower_count bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then raise exception 'AUTH_REQUIRED' using errcode = '42501'; end if;
  return query select p.user_id, p.creator_name, p.bio,
    (select count(*) from public.community_submissions s where s.owner_user_id = p.user_id and s.status = 'approved'),
    (select count(*) from public.v3_creator_follows fc where fc.creator_id = p.user_id)
  from public.v3_creator_follows f join public.v3_creator_profiles p on p.user_id = f.creator_id
  where f.follower_id = (select auth.uid()) and p.is_public = true order by f.created_at desc;
end; $$;

create function public.v3_set_follow(p_creator uuid, p_follow boolean) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then raise exception 'AUTH_REQUIRED' using errcode = '42501'; end if;
  if p_creator is null or p_follow is null or p_creator = (select auth.uid())
    then raise exception 'CREATOR_NOT_AVAILABLE' using errcode = '42501'; end if;
  if p_follow then
    if not exists (select 1 from public.v3_creator_profiles p where p.user_id = p_creator and p.is_public = true)
      then raise exception 'CREATOR_NOT_AVAILABLE' using errcode = '42501'; end if;
    insert into public.v3_creator_follows(follower_id, creator_id) values ((select auth.uid()), p_creator)
      on conflict do nothing;
  else
    delete from public.v3_creator_follows where follower_id = (select auth.uid()) and creator_id = p_creator;
  end if;
end; $$;

create function public.v3_public_submission_extras()
returns table (submission_id uuid, creator_id uuid, creator_name text, like_count bigint, comment_count bigint, liked_by_me boolean)
language sql stable security definer set search_path = '' as $$
  select s.id,
    case when p.is_public then p.user_id else null end,
    case when p.is_public then p.creator_name else 'Community Creator' end,
    (select count(*) from public.v3_submission_likes l where l.submission_id = s.id),
    (select count(*) from public.v3_submission_comments c where c.submission_id = s.id and c.is_hidden = false),
    (select auth.uid()) is not null and exists (
      select 1 from public.v3_submission_likes l where l.submission_id = s.id and l.user_id = (select auth.uid()))
  from public.community_submissions s left join public.v3_creator_profiles p on p.user_id = s.owner_user_id
  where s.status = 'approved';
$$;

create function public.v3_set_submission_like(p_submission uuid, p_like boolean) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then raise exception 'AUTH_REQUIRED' using errcode = '42501'; end if;
  if p_submission is null or p_like is null or not exists (
    select 1 from public.community_submissions s where s.id = p_submission and s.status = 'approved')
    then raise exception 'SUBMISSION_NOT_AVAILABLE' using errcode = '42501'; end if;
  if p_like then
    insert into public.v3_submission_likes(user_id, submission_id) values ((select auth.uid()), p_submission)
      on conflict do nothing;
  else
    delete from public.v3_submission_likes where user_id = (select auth.uid()) and submission_id = p_submission;
  end if;
end; $$;

create function public.v3_public_comments(p_submission uuid)
returns table (id uuid, body text, author_name text, created_at timestamptz, mine boolean)
language sql stable security definer set search_path = '' as $$
  select c.id, c.body, coalesce(case when p.is_public then p.creator_name end, 'Community Creator'),
    c.created_at, (select auth.uid()) = c.author_user_id
  from public.v3_submission_comments c
  join public.community_submissions s on s.id = c.submission_id and s.status = 'approved'
  left join public.v3_creator_profiles p on p.user_id = c.author_user_id
  where c.submission_id = p_submission and c.is_hidden = false order by c.created_at asc;
$$;

create function public.v3_add_comment(p_submission uuid, p_body text)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare new_id uuid;
begin
  if (select auth.uid()) is null then raise exception 'AUTH_REQUIRED' using errcode = '42501'; end if;
  if p_body is null or char_length(btrim(p_body)) not between 1 and 500 or p_body ~ '[[:cntrl:]]'
    then raise exception 'INVALID_COMMENT' using errcode = '22023'; end if;
  if not exists (select 1 from public.community_submissions s where s.id = p_submission and s.status = 'approved')
    then raise exception 'SUBMISSION_NOT_AVAILABLE' using errcode = '42501'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended((select auth.uid())::text, 0));
  if exists (select 1 from public.v3_submission_comments c where c.author_user_id = (select auth.uid())
    and c.created_at > now() - interval '30 seconds') then raise exception 'COMMENT_RATE_LIMIT' using errcode = 'P0001'; end if;
  insert into public.v3_submission_comments(submission_id, author_user_id, body)
    values (p_submission, (select auth.uid()), btrim(p_body)) returning id into new_id;
  return new_id;
end; $$;

create function public.v3_delete_comment(p_comment uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then raise exception 'AUTH_REQUIRED' using errcode = '42501'; end if;
  delete from public.v3_submission_comments where id = p_comment and author_user_id = (select auth.uid());
  if not found then raise exception 'COMMENT_NOT_OWNED' using errcode = '42501'; end if;
end; $$;

create function public.v3_report_content(p_type text, p_target uuid, p_reason text, p_description text)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare new_id uuid;
begin
  if (select auth.uid()) is null then raise exception 'AUTH_REQUIRED' using errcode = '42501'; end if;
  if p_type is null or p_type not in ('submission', 'comment') or p_reason is null
    or p_reason not in ('spam', 'harassment', 'inappropriate', 'other')
    or p_description is null or char_length(p_description) > 500 or p_description ~ '[[:cntrl:]]'
    then raise exception 'INVALID_REPORT' using errcode = '22023'; end if;
  if (p_type = 'submission' and not exists (select 1 from public.community_submissions s
      where s.id = p_target and s.status = 'approved'))
    or (p_type = 'comment' and not exists (select 1 from public.v3_submission_comments c
      join public.community_submissions s on s.id = c.submission_id
      where c.id = p_target and c.is_hidden = false and s.status = 'approved'))
    then raise exception 'TARGET_NOT_AVAILABLE' using errcode = '42501'; end if;
  insert into public.v3_content_reports(reporter_user_id, target_type, target_id, reason, description)
    values ((select auth.uid()), p_type, p_target, p_reason, btrim(p_description))
    on conflict (reporter_user_id, target_type, target_id) where status = 'open' do nothing
    returning id into new_id;
  if new_id is null then raise exception 'REPORT_ALREADY_OPEN' using errcode = '23505'; end if;
  return new_id;
end; $$;

create function public.v3_admin_reports(p_status text)
returns table (id uuid, target_type text, target_id uuid, reason text, description text,
  status text, created_at timestamptz, resolution_reason text, target_title text, target_body text, comment_hidden boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.community_is_admin() then raise exception 'ADMIN_REQUIRED' using errcode = '42501'; end if;
  if p_status is not null and p_status not in ('open', 'resolved', 'dismissed')
    then raise exception 'INVALID_STATUS' using errcode = '22023'; end if;
  return query select r.id, r.target_type, r.target_id, r.reason, r.description, r.status,
    r.created_at, r.resolution_reason, s.name,
    case when r.target_type = 'comment' then c.body else s.description end,
    coalesce(c.is_hidden, false)
  from public.v3_content_reports r
  left join public.v3_submission_comments c on r.target_type = 'comment' and c.id = r.target_id
  left join public.community_submissions s on s.id = case when r.target_type = 'submission' then r.target_id else c.submission_id end
  where p_status is null or r.status = p_status order by r.created_at desc;
end; $$;

create function public.v3_resolve_report(p_report uuid, p_action text, p_note text, p_hide_comment boolean)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare target public.v3_content_reports;
begin
  if not public.community_is_admin() then raise exception 'ADMIN_REQUIRED' using errcode = '42501'; end if;
  if p_action is null or p_action not in ('resolved', 'dismissed') or p_note is null
    or char_length(btrim(p_note)) not between 10 and 500 or p_hide_comment is null
    then raise exception 'INVALID_RESOLUTION' using errcode = '22023'; end if;
  select * into target from public.v3_content_reports where id = p_report and status = 'open' for update;
  if not found then raise exception 'REPORT_NOT_OPEN' using errcode = '42501'; end if;
  if p_hide_comment and (target.target_type <> 'comment' or p_action <> 'resolved')
    then raise exception 'INVALID_HIDE' using errcode = '22023'; end if;
  if p_hide_comment then update public.v3_submission_comments set is_hidden = true,
    hidden_by = (select auth.uid()) where id = target.target_id; end if;
  update public.v3_content_reports set status = p_action, resolution_reason = btrim(p_note),
    moderator_user_id = (select auth.uid()), resolved_at = now() where id = p_report;
end; $$;

revoke all on function public.v3_my_creator_profile(), public.v3_save_creator_profile(text,text,boolean),
  public.v3_public_creators(), public.v3_public_creator_submissions(uuid), public.v3_my_following(),
  public.v3_set_follow(uuid,boolean), public.v3_public_submission_extras(),
  public.v3_set_submission_like(uuid,boolean), public.v3_public_comments(uuid),
  public.v3_add_comment(uuid,text), public.v3_delete_comment(uuid),
  public.v3_report_content(text,uuid,text,text), public.v3_admin_reports(text),
  public.v3_resolve_report(uuid,text,text,boolean) from public, anon, authenticated;
grant execute on function public.v3_public_creators(), public.v3_public_creator_submissions(uuid),
  public.v3_public_submission_extras(), public.v3_public_comments(uuid) to anon, authenticated;
grant execute on function public.v3_my_creator_profile(), public.v3_save_creator_profile(text,text,boolean),
  public.v3_my_following(), public.v3_set_follow(uuid,boolean), public.v3_set_submission_like(uuid,boolean),
  public.v3_add_comment(uuid,text), public.v3_delete_comment(uuid),
  public.v3_report_content(text,uuid,text,text), public.v3_admin_reports(text),
  public.v3_resolve_report(uuid,text,text,boolean) to authenticated;
commit;
