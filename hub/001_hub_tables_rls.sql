-- ════════════════════════════════════════════════════════════════════════════
-- DaniL.J CEO 허브 — hub_* 테이블 4종 + 소유자 RLS  (추가형 · 2027-01-01)
--
-- 프로젝트 : bps-incheon-free  (ref biafggoqmogxfqnveouw · ap-northeast-1 Tokyo · Free $0)
-- 적용     : Supabase ▸ SQL Editor 에 이 파일 전체를 붙여넣고 1회 실행 (여러 번 실행해도 안전)
--
--   · hub_tasks          — 할 일 · 프로젝트 상태 카드 카탈로그 (공개 시드는 web/tasks.json)
--   · hub_done           — 완료 기록 (회차별 · 되돌리기 = DELETE)
--   · hub_proposals      — 피클 · Claude 개선 제안 큐 (승인 / 보류 / 거절)
--   · hub_public_summary — 익명 건수 요약 (고객 대기 등 · 개인정보 0건)
--
-- 원칙
--   · 기존 bps_profiles · bps_customers · bps_quotes · sn_workspaces · sn_state 는
--     테이블 · 정책 · 트리거 · 권한 일절 수정하지 않는다 (이 파일은 hub_* 만 만든다).
--   · 네 테이블 모두 RLS ON · 소유자(auth.uid() = owner_id)만 SELECT/INSERT/UPDATE/DELETE
--     · anon 은 전면 차단(권한 회수 → 401) · 다른 로그인 사용자도 0행.
--   · 고객 실명 · 전화번호 · 계약 금액 · 개인 잔고는 어느 컬럼에도 넣지 않는다.
--     (BYD 고객은 별칭 · 기한 · CRM 링크만 / 인천 BPS 원본은 원래 bps_* 테이블에만)
-- ════════════════════════════════════════════════════════════════════════════

-- ─────────────────────────────────────────────────────────────────────────
-- 0. updated_at 자동 갱신 함수 (hub_* 전용)
-- ─────────────────────────────────────────────────────────────────────────
create or replace function public.hub_touch_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- ─────────────────────────────────────────────────────────────────────────
-- 1. hub_tasks — 할 일 · 프로젝트 상태 카드
--    · kind = 'task'    → 체크하는 할 일
--    · kind = 'project' → 프로젝트 상태 카드 (evidence.stage · evidence.next · evidence.links)
--    · cadence = once | daily | weekly | monthly (반복은 회차별 완료를 hub_done 에 기록)
--    · sensitivity = public → web/tasks.json 시드에도 있음 / private → 이 테이블에만 있음
--      (BYD 고객 재연락 등은 private + 별칭 · 기한 · CRM 링크만! 실명 · 전화 0건)
-- ─────────────────────────────────────────────────────────────────────────
create table if not exists public.hub_tasks (
  owner_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id          text not null check (char_length(id) between 1 and 80),
  kind        text not null default 'task'   check (kind in ('task','project')),
  title       text not null check (char_length(title) between 1 and 200),
  domain      text not null default 'work'   check (domain in ('work','content','project','life')),
  cadence     text not null default 'once'   check (cadence in ('once','daily','weekly','monthly')),
  due_date    date,
  due_time    text,
  status      text not null default 'active' check (status in ('active','paused','archived')),
  priority    smallint not null default 2    check (priority between 1 and 5),
  action      jsonb not null default '{}'::jsonb,   -- {"type":"link|copy|none","label":"..."}
  guide       text,
  link        text,
  evidence    jsonb not null default '{}'::jsonb,   -- {"copy_text","copy_html","badge","stage","next","links":[],"metrics":[]}
  source      text not null default 'seed',          -- seed | pickle | byd-crm | manual
  sensitivity text not null default 'public' check (sensitivity in ('public','private')),
  sort_order  integer not null default 100,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (owner_id, id)
);

comment on table public.hub_tasks is
  'DaniL.J CEO 허브 — 할 일·프로젝트 카드. 소유자(owner_id=auth.uid())만 접근. 고객 실명·전화·금액 0건.';

create index if not exists hub_tasks_owner_domain_idx on public.hub_tasks (owner_id, domain);
create index if not exists hub_tasks_owner_due_idx    on public.hub_tasks (owner_id, due_date);
create index if not exists hub_tasks_owner_kind_idx   on public.hub_tasks (owner_id, kind);

-- ─────────────────────────────────────────────────────────────────────────
-- 2. hub_done — 완료 기록 (회차별)
--    · occurrence_key: once → 'once' / daily → 'YYYY-MM-DD' / weekly → 'YYYY-Www' / monthly → 'YYYY-MM'
--    · 되돌리기 = 해당 행 DELETE
-- ─────────────────────────────────────────────────────────────────────────
create table if not exists public.hub_done (
  owner_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  task_id        text not null,
  occurrence_key text not null default 'once' check (char_length(occurrence_key) between 1 and 16),
  done_at        timestamptz not null default now(),
  note           text,
  primary key (owner_id, task_id, occurrence_key),
  constraint hub_done_task_fk foreign key (owner_id, task_id)
    references public.hub_tasks (owner_id, id) on delete cascade
);

comment on table public.hub_done is
  'DaniL.J CEO 허브 — 완료 기록(회차별). 소유자만 접근. 되돌리기는 DELETE.';

create index if not exists hub_done_owner_done_idx on public.hub_done (owner_id, done_at desc);

-- ─────────────────────────────────────────────────────────────────────────
-- 3. hub_proposals — 피클 · Claude 개선 제안 큐
--    · status: pending(승인 대기) | approved(승인) | hold(보류) | rejected(거절)
-- ─────────────────────────────────────────────────────────────────────────
create table if not exists public.hub_proposals (
  owner_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id             text not null check (char_length(id) between 1 and 80),
  ref            text,                                   -- '#20'
  title          text not null check (char_length(title) between 1 and 200),
  area           text,                                   -- 'Clipko Biz' · 'BMW · MINI | DaniL.J'
  body           text,
  benefit        text,
  cost           text,
  status         text not null default 'pending' check (status in ('pending','approved','hold','rejected')),
  decision_note  text,
  decided_at     timestamptz,
  source         text not null default 'pickle',         -- pickle | claude | seed
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  primary key (owner_id, id)
);

comment on table public.hub_proposals is
  'DaniL.J CEO 허브 — 개선 제안 큐(승인/보류/거절). 소유자만 접근.';

create index if not exists hub_proposals_owner_status_idx on public.hub_proposals (owner_id, status);

-- ─────────────────────────────────────────────────────────────────────────
-- 4. hub_public_summary — 익명 건수 요약 (고객 대기 · 마지막 CRM 갱신 시각)
--    · 예) key='crm' → summary={"new":2,"followups":3,"visits":1,"status":"ok"}
--    · 개인정보 0건 — 건수 · 시각 · 상태만. 실패는 status='failed' + error 1줄로 구분(0건과 구분).
-- ─────────────────────────────────────────────────────────────────────────
create table if not exists public.hub_public_summary (
  owner_id   uuid not null default auth.uid() references auth.users(id) on delete cascade,
  key        text not null check (char_length(key) between 1 and 40),   -- 'crm' | 'bps' | 'all'
  summary    jsonb not null default '{}'::jsonb,
  source     text not null default 'pickle',
  updated_at timestamptz not null default now(),
  primary key (owner_id, key)
);

comment on table public.hub_public_summary is
  'DaniL.J CEO 허브 — 익명 건수 요약(고객 대기 등). 소유자만 접근. 개인정보 0건.';

-- ─────────────────────────────────────────────────────────────────────────
-- 5. updated_at 트리거
-- ─────────────────────────────────────────────────────────────────────────
drop trigger if exists hub_tasks_touch on public.hub_tasks;
create trigger hub_tasks_touch
  before update on public.hub_tasks
  for each row execute function public.hub_touch_updated_at();

drop trigger if exists hub_proposals_touch on public.hub_proposals;
create trigger hub_proposals_touch
  before update on public.hub_proposals
  for each row execute function public.hub_touch_updated_at();

drop trigger if exists hub_public_summary_touch on public.hub_public_summary;
create trigger hub_public_summary_touch
  before update on public.hub_public_summary
  for each row execute function public.hub_touch_updated_at();

-- ─────────────────────────────────────────────────────────────────────────
-- 6. RLS ON
-- ─────────────────────────────────────────────────────────────────────────
alter table public.hub_tasks          enable row level security;
alter table public.hub_done           enable row level security;
alter table public.hub_proposals      enable row level security;
alter table public.hub_public_summary enable row level security;

-- ─────────────────────────────────────────────────────────────────────────
-- 7. RLS 정책 — 소유자(auth.uid() = owner_id)만 전부 허용 (테이블마다 4개)
-- ─────────────────────────────────────────────────────────────────────────
-- hub_tasks
drop policy if exists hub_tasks_select_own on public.hub_tasks;
create policy hub_tasks_select_own on public.hub_tasks
  for select to authenticated using (owner_id = auth.uid());

drop policy if exists hub_tasks_insert_own on public.hub_tasks;
create policy hub_tasks_insert_own on public.hub_tasks
  for insert to authenticated with check (owner_id = auth.uid());

drop policy if exists hub_tasks_update_own on public.hub_tasks;
create policy hub_tasks_update_own on public.hub_tasks
  for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());

drop policy if exists hub_tasks_delete_own on public.hub_tasks;
create policy hub_tasks_delete_own on public.hub_tasks
  for delete to authenticated using (owner_id = auth.uid());

-- hub_done
drop policy if exists hub_done_select_own on public.hub_done;
create policy hub_done_select_own on public.hub_done
  for select to authenticated using (owner_id = auth.uid());

drop policy if exists hub_done_insert_own on public.hub_done;
create policy hub_done_insert_own on public.hub_done
  for insert to authenticated with check (owner_id = auth.uid());

drop policy if exists hub_done_update_own on public.hub_done;
create policy hub_done_update_own on public.hub_done
  for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());

drop policy if exists hub_done_delete_own on public.hub_done;
create policy hub_done_delete_own on public.hub_done
  for delete to authenticated using (owner_id = auth.uid());

-- hub_proposals
drop policy if exists hub_proposals_select_own on public.hub_proposals;
create policy hub_proposals_select_own on public.hub_proposals
  for select to authenticated using (owner_id = auth.uid());

drop policy if exists hub_proposals_insert_own on public.hub_proposals;
create policy hub_proposals_insert_own on public.hub_proposals
  for insert to authenticated with check (owner_id = auth.uid());

drop policy if exists hub_proposals_update_own on public.hub_proposals;
create policy hub_proposals_update_own on public.hub_proposals
  for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());

drop policy if exists hub_proposals_delete_own on public.hub_proposals;
create policy hub_proposals_delete_own on public.hub_proposals
  for delete to authenticated using (owner_id = auth.uid());

-- hub_public_summary
drop policy if exists hub_public_summary_select_own on public.hub_public_summary;
create policy hub_public_summary_select_own on public.hub_public_summary
  for select to authenticated using (owner_id = auth.uid());

drop policy if exists hub_public_summary_insert_own on public.hub_public_summary;
create policy hub_public_summary_insert_own on public.hub_public_summary
  for insert to authenticated with check (owner_id = auth.uid());

drop policy if exists hub_public_summary_update_own on public.hub_public_summary;
create policy hub_public_summary_update_own on public.hub_public_summary
  for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());

drop policy if exists hub_public_summary_delete_own on public.hub_public_summary;
create policy hub_public_summary_delete_own on public.hub_public_summary
  for delete to authenticated using (owner_id = auth.uid());

-- ─────────────────────────────────────────────────────────────────────────
-- 8. 권한(GRANT) — anon · PUBLIC 전면 차단, authenticated 만 (RLS 가 다시 소유자로 좁힘)
-- ─────────────────────────────────────────────────────────────────────────
revoke all on public.hub_tasks, public.hub_done, public.hub_proposals, public.hub_public_summary from public;
revoke all on public.hub_tasks, public.hub_done, public.hub_proposals, public.hub_public_summary from anon;

grant select, insert, update, delete on public.hub_tasks, public.hub_done, public.hub_proposals, public.hub_public_summary to authenticated;

revoke truncate, references, trigger on public.hub_tasks, public.hub_done, public.hub_proposals, public.hub_public_summary from authenticated;

revoke all on function public.hub_touch_updated_at() from public;
revoke all on function public.hub_touch_updated_at() from anon;

-- PostgREST 스키마 캐시 새로고침
notify pgrst, 'reload schema';

-- ════════════════════════════════════════════════════════════════════════════
-- 적용 후 확인 (SQL Editor 에서 실행해 보기 — 읽기 전용)
--   select table_name from information_schema.tables
--    where table_schema='public' and table_name like 'hub_%' order by 1;      -- 4행
--   select tablename, policyname, cmd from pg_policies
--    where tablename like 'hub_%' order by 1,3;                               -- 16행 (4×4)
--   select tablename, rowsecurity from pg_tables
--    where tablename like 'hub_%';                                            -- rowsecurity = true 4행
-- 기존 테이블 무영향 확인
--   select count(*) from public.bps_customers;  -- 그대로
-- ════════════════════════════════════════════════════════════════════════════
