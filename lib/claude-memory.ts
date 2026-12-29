import "server-only";
import { createServiceClient } from "@/lib/auth";

// Claude(기술 AI PM) 기억 저장소. 세션이 끝나면 대화 내용은 사라지므로,
// 대표님과 정한 기준·결정사항·진행상황을 여기 적어두고 다음 세션에서 다시 찾아본다.
// 반드시 CLAUDE.md의 규칙(개인정보 금지 등)을 지킨 채로 사용할 것.

export type MemoryStatus = "open" | "done" | "reference";
export type MemoryRow = { id: number; topic: string; summary: string; detail: string | null; status: MemoryStatus; logged_at: string; updated_at: string };

const COLS = "id,topic,summary,detail,status,logged_at,updated_at";
const db = () => createServiceClient();

// 전체(또는 status로 필터한) 기록을 오래된 순으로 가져온다. 새 세션은 작업 시작 전 이걸 먼저 호출할 것.
export async function listMemory(opts: { status?: MemoryStatus } = {}): Promise<MemoryRow[]> {
  let q = db().from("claude_memory").select(COLS).order("id", { ascending: true });
  if (opts.status) q = q.eq("status", opts.status);
  const { data, error } = await q;
  if (error) return [];
  return (data as MemoryRow[]) ?? [];
}

// 중요한 결정사항/진행상황/문제를 기록한다. 고객 개인정보(이름·전화번호·주소)는 절대 넣지 말 것.
export async function logMemory(v: { topic: string; summary: string; detail?: string; status?: MemoryStatus }) {
  const topic = (v.topic ?? "").trim().slice(0, 200);
  const summary = (v.summary ?? "").trim().slice(0, 500);
  if (!topic || !summary) return { ok: false as const, error: "topic과 summary는 필수입니다." };
  const row = {
    topic,
    summary,
    detail: (v.detail ?? "").trim().slice(0, 4000) || null,
    status: v.status ?? ("open" as MemoryStatus),
  };
  const { data, error } = await db().from("claude_memory").insert(row).select("id").single();
  if (error) return { ok: false as const, error: "저장하지 못했습니다." };
  return { ok: true as const, id: data.id as number };
}

// 기존 기록의 상태를 바꾼다 (예: open -> done)
export async function updateMemoryStatus(id: number, status: MemoryStatus) {
  const { error } = await db().from("claude_memory").update({ status, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) return { ok: false as const, error: "업데이트하지 못했습니다." };
  return { ok: true as const };
}
