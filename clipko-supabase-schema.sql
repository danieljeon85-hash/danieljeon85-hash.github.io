-- ════════════════════════════════════════════════════════════════════════
-- Clipko · Clipko Biz — Supabase 프로젝트 스키마 (clipko-free, free plan)
-- Project URL : https://bifbwpthwshxiozkxqkm.supabase.co  (ap-northeast-1 · Tokyo)
-- anon public key : family-studio/cloud.js · clipko-biz/cloud.js 의 CLOUD_CONFIG 에 설정됨
-- 적용: Supabase ▸ SQL Editor 에서 이 파일 전체를 실행 (2026-12-30 적용 완료)
-- 앱 구분은 app 컬럼 ('clipko' = 가족용 Clipko, 'clipko-biz' = Clipko Biz)
-- ════════════════════════════════════════════════════════════════════════

create table if not exists public.clipko_jobs (
  id text primary key,
  app text not null default 'clipko',
  user_id uuid references auth.users(id) on delete cascade default auth.uid(),
  title text,
  caption text,
  mood text,
  channels jsonb default '[]'::jsonb,
  media_name text,
  thumb text,
  meta jsonb default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.clipko_jobs enable row level security;

drop policy if exists "clipko_jobs_own_rows" on public.clipko_jobs;
create policy "clipko_jobs_own_rows" on public.clipko_jobs
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create index if not exists clipko_jobs_created_at_idx on public.clipko_jobs (created_at desc);
create index if not exists clipko_jobs_app_idx on public.clipko_jobs (app);

-- 새 Supabase 프로젝트는 anon/authenticated 기본 권한이 없으므로 명시적으로 부여
grant select, insert, update, delete on public.clipko_jobs to authenticated;
grant select on public.clipko_jobs to anon;
