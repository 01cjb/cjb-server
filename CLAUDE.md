# 이 저장소에서 일하는 Claude에게

이 저장소(cjb-server, 뷰티웰 B2B/VIP 사이트 + cjb업무시스템)에서 작업하는 모든 Claude 세션은 아래 순서를 지킵니다. 대표님(CDM 백지민)이 2026-12-29에 정한 규칙입니다.

## 1. 작업 시작 전 — 기억 테이블부터 읽기

Supabase(01cjb 조직, `beauty_well_project`, 프로젝트ref `sforkxsrudzidwdjoisw`)의 `public.claude_memory` 테이블은 이전 세션들이 남긴 기록(결정사항·진행상황·미해결 건·사이트 구조 설명)입니다. 대화가 길어져 압축되면 세세한 내용은 사라지므로, 이 테이블이 세션 간 유일하게 남는 "진짜 기억"입니다.

작업을 시작하기 전에 반드시:

```sql
select topic, summary, detail, status from public.claude_memory order by id;
```

이 쿼리를 먼저 실행해서 전체 내용을 읽으세요. 특히 `topic`이 `00.`이나 `0.`으로 시작하는 항목(운영규칙, 전체 사이트·시스템 지도)을 먼저 확인합니다.

**조회 방법 (하나를 고르세요):**
- 코드에서: `lib/claude-memory.ts`의 `listMemory()` 사용 (서버 환경변수 `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_SUPABASE_URL`이 설정돼 있을 때)
- 브라우저로: 로그인된 크롬이 있으면 `https://supabase.com/dashboard/project/sforkxsrudzidwdjoisw/sql/new`에서 위 쿼리를 직접 실행
- 둘 다 안 되면: 대표님께 "claude_memory 테이블 내용 복사해서 붙여넣어 주세요"라고 요청

## 2. 작업 중/후 — 중요한 일은 그때그때 기록

다음에 해당하면 압축되기 전에 바로 `claude_memory`에 insert 하세요. 할 일 목록에만 적어두고 넘어가지 마세요.

- 대표님이 확정해준 기준·결정사항
- 새로 발견한 문제/버그 (미해결인 채로 끝났어도 반드시 기록)
- 완료한 작업의 핵심 결과
- 다음 세션이 꼭 알아야 할 배경지식

```sql
insert into public.claude_memory (topic, summary, detail, status)
values ('짧은 제목', '한 줄 요약', '조금 더 긴 설명(선택)', 'open'); -- open|done|reference
```

코드에서는 `lib/claude-memory.ts`의 `logMemory({ topic, summary, detail, status })`를 쓰세요.

## 3. 지켜야 할 것

- **고객 이름·전화번호·주소 등 개인정보는 이 테이블에 절대 적지 않습니다.** (사방넷/뷰카/로젠 작업 결과를 기록할 때도 건수·요약만 남기고 개인정보는 뺍니다)
- `00. Claude에게 주는 규칙` 항목은 지우거나 덮어쓰지 않습니다. 규칙이 바뀌면 새 항목을 추가하세요.
- 비밀번호·인증번호·카드정보는 어디에도 입력하지 않습니다 (대표님이 직접 로그인/결제).
- `status`는 open(미해결·진행중) / done(완료) / reference(참고용 배경지식)로 구분합니다.

## 참고 — 이 프로젝트가 뭔지

새 세션에서 길게 코드를 뒤지기 전에, `claude_memory`의 `0. 전체 사이트·시스템 지도` 항목을 먼저 읽으면 뉴 뷰티웰 사이트·구사이트·사방넷·로젠택배·뷰카·cjb업무시스템·GitHub·Vercel·Supabase 전체 구조가 한 번에 정리돼 있습니다.
