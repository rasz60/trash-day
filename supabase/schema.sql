-- 배출일 토스 알림 구독. Supabase SQL Editor에 전체를 붙여넣고 실행하세요. 여러 번 실행해도 안전해요.
-- 앱(공개 anon 키)은 테이블에 직접 접근할 수 없고 아래 두 함수만 호출할 수 있어요.
create table if not exists public.subscriptions (
  anon_key   text primary key check (length(anon_key) between 16 and 256),  -- 토스 getAnonymousKey() 해시
  region     text not null check (region ~ '^[0-9]{7}$'),
  spot       text not null check (spot ~ '^([0-9a-f]{10}|all)$'),
  schedule   text not null check (schedule ~ '^[0-9a-f]{10}$'),
  kinds      text[] not null check (cardinality(kinds) between 1 and 3 and kinds <@ array['general','food','recycle']),
  last_sent  date,                                                        -- 마지막 발송일 (하루 한 번 제한)
  updated_at timestamptz not null default now()
);
alter table public.subscriptions enable row level security;
revoke all on public.subscriptions from anon, authenticated;

create or replace function public.save_subscription(p_anon_key text, p_region text, p_spot text, p_schedule text, p_kinds text[])
returns void language sql security definer set search_path = '' as $$
  insert into public.subscriptions (anon_key, region, spot, schedule, kinds)
  values (p_anon_key, p_region, p_spot, p_schedule, p_kinds)
  on conflict (anon_key) do update
    set region = excluded.region, spot = excluded.spot, schedule = excluded.schedule, kinds = excluded.kinds, updated_at = now();
$$;
create or replace function public.delete_subscription(p_anon_key text)
returns void language sql security definer set search_path = '' as $$
  delete from public.subscriptions where anon_key = p_anon_key;
$$;
revoke all on function public.save_subscription(text, text, text, text, text[]) from public;
revoke all on function public.delete_subscription(text) from public;
grant execute on function public.save_subscription(text, text, text, text, text[]) to anon;
grant execute on function public.delete_subscription(text) to anon;
