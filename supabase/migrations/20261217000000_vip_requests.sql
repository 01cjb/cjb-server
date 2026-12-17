-- 뷰티웰 VIP 인증 요청 (2026-12-17)
-- 소비자가 쇼핑몰 AI 비서 「미니」에서 VIP(미용실회원) 인증을 신청하면 여기로 들어오고,
-- 업무 시스템 「VIP 인증(미용사)」 메뉴(salon-cert)에서 확인 후 승인·반려한다.
-- 기존 salon_verifications(사업자등록증 기반)와 별개인, 면허·자격증 기반 간편 신청.
-- 개인정보(이름·면허증 사진)를 담으므로 서버(service_role)만 읽고 쓴다. 공개 읽기 없음.

create table if not exists public.vip_requests (
  id            bigint generated always as identity primary key,
  user_id       uuid references auth.users(id) on delete set null,  -- 로그인 상태로 신청하면 연결됨(비로그인 null)
  name          text not null,                 -- ① 성함
  bw_id         text not null,                 -- ② 뷰티웰 아이디
  welly         boolean not null default false,-- ③ 웰리케어 사용 (유:true / 무:false)
  salon_name    text not null,                 -- ④ 매장명
  license_path  text,                          -- ⑤ 면허증(자격증) 사진 — storage: vip-docs/...
  phone         text,                          -- 선택: 연락처(있으면)
  status        text not null default 'pending' check (status in ('pending','approved','rejected')),
  memo          text,                          -- 반려 사유·담당자 메모
  handled_by    text,                          -- 처리한 직원 이름
  handled_at    timestamptz,
  created_at    timestamptz not null default now()
);
create index if not exists vip_requests_status_idx on public.vip_requests (status);
create index if not exists vip_requests_created_idx on public.vip_requests (created_at desc);

alter table public.vip_requests enable row level security;
revoke all on public.vip_requests from anon, authenticated;
grant all on public.vip_requests to service_role;
grant usage, select on all sequences in schema public to service_role;

-- 승인 → 로그인 회원이면 등급 salon(미용실회원) 자동 반영 (salon_verifications와 같은 방식)
-- 비로그인 신청(user_id 없음)은 담당자가 뷰티웰 아이디로 찾아 수동 처리
create or replace function public.apply_vip_request_approval() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'approved' and old.status <> 'approved' and new.user_id is not null then
    update public.profiles
       set grade_id = case when grade_id = 'vip' then 'vip' else 'salon' end,
           company_name = coalesce(company_name, new.salon_name)
     where id = new.user_id;
  end if;
  return new;
end $$;
drop trigger if exists vip_request_approval on public.vip_requests;
create trigger vip_request_approval after update on public.vip_requests for each row execute function public.apply_vip_request_approval();
