-- 업무 시스템: 테스트 계정 (2026-12-16)
-- 로그인 화면의 「테스트 계정으로 입장」 버튼용. PIN이 없어 이름·PIN 로그인으로는 못 들어오고,
-- 볼 수 있는 메뉴는 코드에서 SKU 목록 하나로 고정 (lib/work/auth.ts TEST_MENUS)
-- 끄려면: 사용자·권한 화면에서 이 계정을 「사용 중지」
insert into public.work_users (id, name, team, position, is_owner, status, memo)
values ('00000000-0000-4000-8000-000000000001', '테스트 계정', 'design', '테스트', false, 'active', '테스트 입장 버튼용 (SKU 목록만 보기)')
on conflict (id) do nothing;

insert into public.work_user_menus (user_id, menu_key)
values ('00000000-0000-4000-8000-000000000001', 'sku')
on conflict do nothing;
