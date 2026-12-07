-- VitalPlate cloud setup for Supabase.
-- Run once: Supabase dashboard > SQL Editor > New query > paste all of this > Run.

-- 1. Usernames (unique, public handle only; emails stay private in auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_]{3,20}$'),
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
drop policy if exists "read own profile" on public.profiles;
create policy "read own profile" on public.profiles for select to authenticated using (id = (select auth.uid()));

-- Create the profile row automatically when someone signs up (username comes from sign-up metadata).
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, username)
  values (new.id, lower(new.raw_user_meta_data ->> 'username'));
  return new;
end; $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Lets the sign-up form check whether a username is free (returns only true/false).
create or replace function public.username_available(name text) returns boolean
language sql security definer set search_path = '' stable as $$
  select not exists (select 1 from public.profiles where username = lower(name));
$$;
grant execute on function public.username_available(text) to anon, authenticated;

-- 2. Each user's VitalPlate data: one private row per account
create table if not exists public.vitalplate_data (
  user_id uuid primary key references auth.users(id) on delete cascade default auth.uid(),
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.vitalplate_data enable row level security;
drop policy if exists "own data: select" on public.vitalplate_data;
drop policy if exists "own data: insert" on public.vitalplate_data;
drop policy if exists "own data: update" on public.vitalplate_data;
drop policy if exists "own data: delete" on public.vitalplate_data;
create policy "own data: select" on public.vitalplate_data for select to authenticated using (user_id = (select auth.uid()));
create policy "own data: insert" on public.vitalplate_data for insert to authenticated with check (user_id = (select auth.uid()));
create policy "own data: update" on public.vitalplate_data for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own data: delete" on public.vitalplate_data for delete to authenticated using (user_id = (select auth.uid()));
