-- ════════════════════════════════════════════════════════════════════════════
-- My Desk(/hub/) — 📰 오늘의 신문 2면 결재 투표  hub_news_votes  (추가형 · 2027-01-02 · ?v=dj15)
--
-- 프로젝트 : bps-incheon-free  (ref biafggoqmogxfqnveouw · ap-northeast-1 Tokyo · Free $0)
-- 적용     : Supabase ▸ SQL Editor 에 이 파일 전체를 붙여넣고 1회 실행 (여러 번 실행해도 안전)
--
--   · hub_news_votes — 오늘의 신문 2면(취향 & 결재) 1탭 투표 (👍 up / 🤔 hold / 👎 down)
--   · item_id    = morning-news.json  page2.items[].id  (예: p2-20270102-01) — 기본키
--   · news_date  = 신문 날짜 YYYY-MM-DD (매일 06:02 아침 실행이 이 날짜로 조회)
--   · title      = 카드 제목 (아침 실행이 결과를 읽을 때 바로 쓰도록 비정규화)
--   · vote       = 'up'(👍 좋음) | 'hold'(🤔 보류) | 'down'(👎 싫음)
--   · user_id    = 소유자 (기본값 auth.uid() · RLS 기준 컬럼 · hub_tasks.owner_id 와 동일인)
--
-- 원칙
--   · 기존 hub_tasks · hub_done · hub_proposals · hub_public_summary · hub_shortcuts 와
--     bps_* · sn_* 는 일절 수정하지 않는다 (이 파일은 hub_news_votes 만 만든다).
--   · RLS ON · 소유자(user_id = auth.uid())만 SELECT/INSERT/UPDATE/DELETE (hub_tasks 와 동일)
--     · anon 은 전면 차단(권한 회수 → 401) · 다른 로그인 사용자도 0행.
--   · 고객 실명 · 전화번호 · 계약 금액 · 개인 잔고는 어느 컬럼에도 넣지 않는다.
-- ════════════════════════════════════════════════════════════════════════════

-- ─────────────────────────────────────────────────────────────────────────
-- 1. hub_news_votes — 오늘의 신문 2면 결재 (아이템당 1행 · 바꾸면 UPDATE)
-- ─────────────────────────────────────────────────────────────────────────
create table if not exists public.hub_news_votes (
  item_id    text primary key check (char_length(item_id) between 1 and 80),
  news_date  text not null check (news_date ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
  title      text check (char_length(title) <= 300),
  vote       text not null check (vote in ('up', 'hold', 'down')),
  updated_at timestamptz not null default now(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade
);

comment on table public.hub_news_votes is
  'My Desk — 오늘의 신문 2면 결재(👍 up / 🤔 hold / 👎 down). 소유자(user_id=auth.uid())만 접근. 개인정보 0건.';

create index if not exists hub_news_votes_user_date_idx on public.hub_news_votes (user_id, news_date, updated_at desc);

-- ─────────────────────────────────────────────────────────────────────────
-- 2. updated_at 자동 갱신 트리거 (001 의 public.hub_touch_updated_at 재사용)
-- ─────────────────────────────────────────────────────────────────────────
drop trigger if exists hub_news_votes_touch on public.hub_news_votes;
create trigger hub_news_votes_touch
  before update on public.hub_news_votes
  for each row execute function public.hub_touch_updated_at();

-- ─────────────────────────────────────────────────────────────────────────
-- 3. RLS ON
-- ─────────────────────────────────────────────────────────────────────────
alter table public.hub_news_votes enable row level security;

-- ─────────────────────────────────────────────────────────────────────────
-- 4. RLS 정책 — 소유자(auth.uid() = user_id)만 전부 허용 (hub_tasks 와 동일 4정책)
-- ─────────────────────────────────────────────────────────────────────────
drop policy if exists hub_news_votes_select_own on public.hub_news_votes;
create policy hub_news_votes_select_own on public.hub_news_votes
  for select to authenticated using (user_id = auth.uid());

drop policy if exists hub_news_votes_insert_own on public.hub_news_votes;
create policy hub_news_votes_insert_own on public.hub_news_votes
  for insert to authenticated with check (user_id = auth.uid());

drop policy if exists hub_news_votes_update_own on public.hub_news_votes;
create policy hub_news_votes_update_own on public.hub_news_votes
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists hub_news_votes_delete_own on public.hub_news_votes;
create policy hub_news_votes_delete_own on public.hub_news_votes
  for delete to authenticated using (user_id = auth.uid());

-- ─────────────────────────────────────────────────────────────────────────
-- 5. 권한(GRANT) — anon · PUBLIC 전면 차단, authenticated 만 (RLS 가 다시 소유자로 좁힘)
-- ─────────────────────────────────────────────────────────────────────────
revoke all on public.hub_news_votes from public;
revoke all on public.hub_news_votes from anon;

grant select, insert, update, delete on public.hub_news_votes to authenticated;

revoke truncate, references, trigger on public.hub_news_votes from authenticated;

-- PostgREST 스키마 캐시 새로고침
notify pgrst, 'reload schema';

-- ════════════════════════════════════════════════════════════════════════════
-- 적용 후 확인 (SQL Editor 에서 실행해 보기 — 읽기 전용)
--   select column_name, data_type, column_default, is_nullable
--     from information_schema.columns where table_schema='public' and table_name='hub_news_votes' order by ordinal_position;
--   select tablename, policyname, cmd, qual, with_check from pg_policies
--    where tablename='hub_news_votes' order by cmd;                              -- 4행
--   select relname, relrowsecurity from pg_class
--    where relname='hub_news_votes';                                             -- relrowsecurity = true
--   select grantee, privilege_type from information_schema.role_table_grants
--    where table_name='hub_news_votes' order by grantee, privilege_type;         -- authenticated 4 · anon 0
-- ════════════════════════════════════════════════════════════════════════════
