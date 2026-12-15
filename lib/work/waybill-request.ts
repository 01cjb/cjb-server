import "server-only";
import { createServiceClient } from "@/lib/auth";
import { workLive, type WorkMe } from "./auth";
import { listPm } from "./pm";

// 송장 등록 요청 — 직원이 「출고 금지 송장번호」를 적고 버튼을 누르면 PM 지시함(pm_directives)에 접수됩니다.
// Claude가 이 요청을 읽고 로젠 엑셀 받기 → 사방넷 입력 → 쇼핑몰 송신까지 진행합니다. 고객 이름·전화번호·주소는 저장하지 않습니다.
export const WAYBILL_PREFIX = "[송장 등록 요청]";
export const SHIP_FIRMS = ["밀본", "FEEL", "예스뷰티"] as const;
const kstDay = (d = new Date()) => new Date(d.getTime() + 9 * 3600e3).toISOString().slice(0, 10);

// 입력칸 → 송장번호 목록 (줄바꿈·쉼표·공백 구분, 하이픈 있어도 없어도 됨)
export function parseSlips(text: string) {
  const ok: string[] = [], bad: string[] = [];
  for (const s of (text ?? "").split(/[\n,;\s]+/).map((x) => x.trim()).filter(Boolean)) {
    const n = s.replace(/-/g, "");
    if (/^\d{10,12}$/.test(n)) { if (!ok.includes(n)) ok.push(n); } else bad.push(s);
  }
  return { ok, bad };
}

export type WaybillReq = { id: number; date: string; slips: string[]; firms: string[]; status: string; result: string | null; by: string | null; at: string };

function toReq(r: { id: number; title: string; body: string | null; status: string; result: string | null; requested_by: string | null; created_at: string }): WaybillReq {
  let slips: string[] = [], firms: string[] = [];
  try { const b = JSON.parse(r.body ?? "{}"); slips = Array.isArray(b.slips) ? b.slips : []; firms = Array.isArray(b.firms) ? b.firms : []; } catch { /* 본문 없음 */ }
  return { id: r.id, date: r.title.replace(WAYBILL_PREFIX, "").trim().slice(0, 10), slips, firms, status: r.status, result: r.result, by: r.requested_by, at: r.created_at };
}

export async function listWaybillReqs(): Promise<WaybillReq[]> {
  return (await listPm({ days: 14 })).filter((r) => r.title.startsWith(WAYBILL_PREFIX)).slice(0, 10).map(toReq);
}

export async function createWaybillReq(me: WorkMe, v: { date: string; slips: string; firms: string[] }) {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(v.date ?? "") ? v.date : kstDay();
  const { ok, bad } = parseSlips(v.slips);
  if (bad.length) return { ok: false as const, error: `송장번호 형식이 아닌 항목이 있습니다: ${bad.slice(0, 5).join(", ")}` };
  if (ok.length > 200) return { ok: false as const, error: "출고 금지 송장번호는 한 번에 200개까지 넣을 수 있습니다." };
  const firms = (v.firms ?? []).filter((f) => (SHIP_FIRMS as readonly string[]).includes(f));
  const title = `${WAYBILL_PREFIX} ${date}`;
  if ((await listWaybillReqs()).some((r) => r.date === date && (r.status === "open" || r.status === "doing")))
    return { ok: false as const, error: `${date} 요청이 이미 접수되어 있습니다. 끝난 뒤에 다시 요청하세요.` };
  const row = { title, body: JSON.stringify({ slips: ok, firms }), requested_by: me.name, priority: "normal", status: "open" as const, result: null, due_date: date };
  if (!workLive()) return { ok: true as const, id: 0, count: ok.length };
  const { data, error } = await createServiceClient().from("pm_directives").insert(row).select("id").single();
  if (error) return { ok: false as const, error: "저장하지 못했습니다." };
  return { ok: true as const, id: data.id as number, count: ok.length };
}
