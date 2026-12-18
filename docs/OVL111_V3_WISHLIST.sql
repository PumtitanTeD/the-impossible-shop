-- Review in the Supabase SQL Editor of your project before running.
-- Creates one new table only. Does not change any existing application table.

create table public.wishlist_items (
  user_id uuid not null references auth.users (id) on delete cascade,
  product_id text not null check (product_id ~ '^OVL-[0-9]{3}$'),
  primary key (user_id, product_id)
);

alter table public.wishlist_items enable row level security;

create policy "wishlist_select_own"
  on public.wishlist_items for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "wishlist_insert_own"
  on public.wishlist_items for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "wishlist_delete_own"
  on public.wishlist_items for delete to authenticated
  using ((select auth.uid()) = user_id);

revoke all on public.wishlist_items from anon, authenticated;
grant select, insert, delete on public.wishlist_items to authenticated;
