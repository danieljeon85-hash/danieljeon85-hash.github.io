-- ════════════════════════════════════════════════════════════════════════════
-- My Desk(/hub/) — 🔄 숏컷 개인 설정 동기화  hub_prefs  (추가형 · 2027-01-02 · ?v=dj17)
--
-- 프로젝트 : bps-incheon-free  (ref biafggoqmogxfqnveouw · ap-northeast-1 Tokyo · Free $0)
-- 적용     : Supabase ▸ SQL Editor 에 이 파일 전체를 붙여넣고 1회 실행 (여러 번 실행해도 안전)
--
--   · hub_prefs — 소유자의 개인 설정 1행 = pref_key 1개 (PC · 아이패드 · 아이폰 공용)
--   · pref_key  = 'pins'            → value = ["blog-write","yt-bmw","ig-bmw","bps-desk","clipko","yt-abide"] (고정 6개 · 순서)
--                 'shortcutLabels'  → value = { "yt-bmw": "BMW.MINI", "ig-bmw": "BMW.MINI", ... } (바꾼 이름만)
--   · value     = jsonb (앱의 localStorage hub.pins.v1 · hub.shortcutLabels.v1 와 같은 모양)
--   · user_id   = 소유자 (기본값 auth.uid() · RLS 기준 컬럼 · hub_tasks.owner_id 와 동일인)
--   · updated_at = 갱신 시각 (트리거가 자동 갱신)
--
-- 원칙
--   · 기존 hub_tasks · hub_done · hub_proposals · hub_public_summary · hub_shortcuts · hub_news_votes 와
--     bps_* · sn_* 는 일절 수정하지 않는다 (이 파일은 hub_prefs 만 만든다).
--   · RLS ON · 소유자(user_id = auth.uid())만 SELECT/INSERT/UPDATE/DELETE (hub_news_votes · hub_tasks 와 동일)
--     · anon 은 전면 차단(권한 회수 → 401) · 다른 로그인 사용자도 0행.
--   · 고객 실명 · 전화번호 · 계약 금액 · 개인 잔고는 어느 컬럼에도 넣지 않는다.
-- ════════════════════════════════════════════════════════════════════════════

-- ─────────────────────────────────────────────────────────────────────────
-- 1. hub_prefs — 숏컷 고정 순서 · 이름 (설정 키당 1행 · 바꾸면 UPDATE)
-- ─────────────────────────────────────────────────────────────────────────
create table if not exists public.hub_prefs (
  pref_key    text primary key check (char_length(pref_key) between 1 and 60),
  value       jsonb not null,
  updated_at  timestamptz not null default now(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade
);

comment on table public.hub_prefs is
  'My Desk — 숏컷 고정 순서(pins)·이름(shortcutLabels) 개인 설정. 소유자(user_id=auth.uid())만 접근. 개인정보 0건.';

create index if not exists hub_prefs_user_idx on public.hub_prefs (user_id, updated_at desc);

-- ─────────────────────────────────────────────────────────────────────────
-- 2. updated_at 자동 갱신 트리거 (001 의 public.hub_touch_updated_at 재사용)
-- ─────────────────────────────────────────────────────────────────────────
drop trigger if exists hub_prefs_touch on public.hub_prefs;
create trigger hub_prefs_touch
  before update on public.hub_prefs
  for each row execute function public.hub_touch_updated_at();

-- ─────────────────────────────────────────────────────────────────────────
-- 3. RLS ON
-- ─────────────────────────────────────────────────────────────────────────
alter table public.hub_prefs enable row level security;

-- ─────────────────────────────────────────────────────────────────────────
-- 4. RLS 정책 — 소유자(auth.uid() = user_id)만 전부 허용 (hub_news_votes 와 동일 4정책)
-- ─────────────────────────────────────────────────────────────────────────
drop policy if exists hub_prefs_select_own on public.hub_prefs;
create policy hub_prefs_select_own on public.hub_prefs
  for select to authenticated using (user_id = auth.uid());

drop policy if exists hub_prefs_insert_own on public.hub_prefs;
create policy hub_prefs_insert_own on public.hub_prefs
  for insert to authenticated with check (user_id = auth.uid());

drop policy if exists hub_prefs_update_own on public.hub_prefs;
create policy hub_prefs_update_own on public.hub_prefs
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists hub_prefs_delete_own on public.hub_prefs;
create policy hub_prefs_delete_own on public.hub_prefs
  for delete to authenticated using (user_id = auth.uid());

-- ─────────────────────────────────────────────────────────────────────────
-- 5. 권한(GRANT) — anon · PUBLIC 전면 차단, authenticated 만 (RLS 가 다시 소유자로 좁힘)
-- ─────────────────────────────────────────────────────────────────────────
revoke all on public.hub_prefs from public;
revoke all on public.hub_prefs from anon;

grant select, insert, update, delete on public.hub_prefs to authenticated;

revoke truncate, references, trigger on public.hub_prefs from authenticated;

-- PostgREST 스키마 캐시 새로고침
notify pgrst, 'reload schema';

-- ════════════════════════════════════════════════════════════════════════════
-- 적용 후 확인 (SQL Editor 에서 실행해 보기 — 읽기 전용)
--   select column_name, data_type, column_default, is_nullable
--     from information_schema.columns where table_schema='public' and table_name='hub_prefs' order by ordinal_position;
--   select tablename, policyname, cmd, qual, with_check from pg_policies
--    where tablename='hub_prefs' order by cmd;                                   -- 4행
--   select relname, relrowsecurity from pg_class
--    where relname='hub_prefs';                                                  -- relrowsecurity = true
--   select grantee, privilege_type from information_schema.role_table_grants
--    where table_name='hub_prefs' order by grantee, privilege_type;              -- authenticated 4 · anon 0
-- ════════════════════════════════════════════════════════════════════════════
