-- 저장한 글: 사용자가 저장 버튼으로 보관한 변환 결과. 본인만 읽고, 고치고, 지울 수 있다.
create table public.saved_articles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  url text not null,
  title text not null default '',
  author text not null default '',
  site text not null default '',
  markdown text not null,
  saved_at timestamptz not null default now(),
  -- 같은 사용자의 같은 주소는 글 하나만 둔다. 다시 저장하면 이 행을 갱신한다.
  unique (user_id, url)
);

-- 목록은 사용자별로 최근 저장 순으로 읽는다.
create index saved_articles_user_saved_at_idx
  on public.saved_articles (user_id, saved_at desc);

alter table public.saved_articles enable row level security;

create policy "saved_articles_select_own" on public.saved_articles
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "saved_articles_insert_own" on public.saved_articles
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "saved_articles_update_own" on public.saved_articles
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "saved_articles_delete_own" on public.saved_articles
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- 로그인하지 않은 요청에는 어떤 권한도 주지 않는다.
revoke all on public.saved_articles from anon, authenticated;
grant select, insert, update, delete on public.saved_articles to authenticated;

-- 다시 저장하면 저장 시각을 데이터베이스가 새로 찍고, 소유자와 id는 바뀌지 않게 고정한다.
create function public.touch_saved_article()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.id = old.id;
  new.user_id = old.user_id;
  new.saved_at = now();
  return new;
end;
$$;

create trigger saved_articles_touch
  before update on public.saved_articles
  for each row execute function public.touch_saved_article();
