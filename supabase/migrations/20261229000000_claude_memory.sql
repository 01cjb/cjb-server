-- Claude(기술 AI PM) 기억 저장소 (2026-12-29)
-- 세션이 끝나면 대화 내용은 사라지므로, 대표님과 정한 기준·결정사항·진행상황을
-- 여기 적어두고 다음 세션에서 Claude가 다시 찾아볼 수 있게 한다.
-- 서버(service_role)만 읽고 씀. 고객 이름·전화번호·주소 등 개인정보는 적지 않는다.

create table if not exists public.claude_memory (
  id          bigint generated always as identity primary key,
  topic       text not null,              -- 짧은 제목 (예: "GitHub 유료 전환 기준")
  summary     text not null,              -- 핵심 내용 요약
  detail      text,                       -- 필요하면 조금 더 긴 설명
  status      text not null default 'open' check (status in ('open','done','reference')),
                                           -- open: 아직 진행/결정 전, done: 끝난 일의 기록, reference: 그냥 참고용 메모
  logged_at   timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists claude_memory_idx on public.claude_memory (logged_at desc);

alter table public.claude_memory enable row level security;
revoke all on public.claude_memory from anon, authenticated;
grant all on public.claude_memory to service_role;
grant usage, select on all sequences in schema public to service_role;
