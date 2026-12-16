-- 사용자 프로필: Auth 사용자와 1:1로 묶이고, 본인만 읽고 수정할 수 있다.
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  full_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

-- 본인 행만 조회, 수정 가능. 삽입은 아래 트리거가 맡고, 삭제는 Auth 사용자 삭제에 따라 연쇄된다.
create policy "profiles_select_own" on public.profiles
  for select to authenticated
  using ((select auth.uid()) = id);

create policy "profiles_update_own" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- 클라이언트가 바꿀 수 있는 열은 표시 이름 하나뿐이다.
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (full_name) on public.profiles to authenticated;

-- 마지막 수정 시각은 애플리케이션이 아니라 데이터베이스가 갱신한다.
create function public.set_profile_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.created_at = old.created_at;
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_profile_updated_at();

-- 새 Auth 사용자가 생기면 프로필을 만든다. 이메일은 이때 한 번만 복사한다.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email)
  values (new.id, new.email);
  return new;
end;
$$;

-- public 스키마의 security definer 함수는 API로 호출될 수 있으므로 Auth 시스템 역할에만 실행 권한을 준다.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
grant execute on function public.handle_new_user() to supabase_auth_admin;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
