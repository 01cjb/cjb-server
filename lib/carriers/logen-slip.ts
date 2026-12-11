import "server-only";
import ExcelJS from "exceljs";
import { adminEnabled, createServiceClient } from "@/lib/auth";

// 로젠 송장번호 엑셀 올리기 — 로젠 「주문등록/출력(복수건)」에서 엑셀저장한 파일
// 송장번호가 붙은 사방넷·뷰카 주문을 「배송중」으로 바꿈 (출고 목록·출고 필요 숫자에서 빠짐)
// 짝짓기: ① 주문번호 ② 받는 분 이름+연락처. 같은 날 같은 받는 분의 다른 주문에도 같은 송장번호를 넣음(한 상자로 나가는 경우)

const cellText = (v: ExcelJS.CellValue): string => {
  if (v == null) return "";
  if (typeof v === "object") {
    if ("richText" in v) return v.richText.map((t) => t.text).join("");
    if ("text" in v) return String(v.text);
    if ("result" in v) return String(v.result ?? "");
  }
  return String(v);
};
const norm = (s: string) => s.replace(/[\s()\[\]]/g, "");
const digits = (s: string | null | undefined) => (s ?? "").replace(/\D/g, "");
const kstDay = (iso: string | null) => (iso ? new Date(new Date(iso).getTime() + 9 * 3600e3).toISOString().slice(0, 10) : "");

export type SlipLine = { slip: string; no: string; name: string; tel: string };
export type SlipResult = { total: number; matched: number; orders: number; unmatched: number; errors: string[] };

export async function readSlips(buf: ArrayBuffer): Promise<SlipLine[]> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf);
  const ws = wb.worksheets[0];
  if (!ws) throw new Error("엑셀에 시트가 없습니다.");
  let headRow = 0;
  const head: Record<string, number> = {};
  for (let i = 1; i <= Math.min(10, ws.rowCount) && !headRow; i++) {
    const cells: Record<string, number> = {};
    ws.getRow(i).eachCell((c, col) => { const t = norm(cellText(c.value)); if (t && !(t in cells)) cells[t] = col; });
    if (Object.keys(cells).some((k) => /운송장|송장번호/.test(k))) { headRow = i; Object.assign(head, cells); }
  }
  if (!headRow) throw new Error("로젠 송장 엑셀이 아닙니다. (운송장번호 칸이 필요합니다)");
  // 로젠 「주문등록/출력(복수건)」 엑셀은 머리글이 두 줄: 윗줄 「수하인」 아래에 「이름·주소·상세주소·전화·휴대폰」이 따로 있음
  // (뒤쪽에 「송하인」 묶음도 같은 이름으로 있으므로, 「수하인」 칸에서 시작해 다음 윗줄 머리글 전까지만 봄)
  const sub: Record<string, number> = {};
  const start = Object.entries(head).find(([k]) => /^(수하인|수취인|받는분)/.test(k))?.[1] ?? 0;
  if (start) {
    const tops = Object.values(head).filter((c) => c > start);
    const end = tops.length ? Math.min(...tops) : start + 8;
    ws.getRow(headRow + 1).eachCell((c, colNo) => { const t = norm(cellText(c.value)); if (t && colNo >= start && colNo < end && !(t in sub)) sub[t] = colNo; });
  }
  const col = (...res: RegExp[]) => { for (const re of res) { const k = Object.keys(head).find((h) => re.test(h)); if (k) return head[k]; } return 0; };
  const C = {
    slip: col(/^운송장번호/, /^송장번호/, /운송장|송장번호/), no: col(/^주문번호/, /주문번호/),
    name: sub["이름"] || col(/^수하인명?$/, /^수취인명?$/, /^받는분/, /수하인|수취인/),
    tel: sub["휴대폰"] || col(/수하인.*(휴대|전화|연락)/, /수취인.*(휴대|전화|연락)/, /^(휴대|전화|연락)/),
    tel2: sub["전화"] || 0,
  };
  if (!C.no && !C.name) throw new Error("로젠 송장 엑셀에 주문번호나 받는 분 이름 칸이 없습니다.");
  const get = (r: ExcelJS.Row, c: number) => (c ? cellText(r.getCell(c).value).replace(/\s+/g, " ").trim() : "");
  const out: SlipLine[] = [];
  ws.eachRow((r, i) => {
    if (i <= headRow) return;
    const slip = digits(get(r, C.slip));
    if (slip.length < 10 || slip.length > 13) return;
    out.push({ slip, no: get(r, C.no).replace(/\.0$/, ""), name: get(r, C.name), tel: digits(get(r, C.tel)) || digits(get(r, C.tel2)) });
  });
  return out;
}

type Item = { name: string; qty: number; tracking_no?: string | null; [k: string]: unknown };
type Cand = { id: number; channel: string; external_order_id: string; ordered_at: string | null; receiver_name: string | null; receiver_phone: string | null; items: Item[] };

// 송장 줄과 출고 대기 주문을 짝지음 → 주문 id 별 송장번호
export function matchSlips(lines: SlipLine[], cands: Cand[]): { hit: Map<number, string>; unmatched: number } {
  const hit = new Map<number, string>();
  const byNo = new Map(cands.map((c) => [c.external_order_id, c]));
  const who = (c: Cand) => `${(c.receiver_name ?? "").trim()}|${digits(c.receiver_phone)}`;
  const byWho = new Map<string, Cand[]>();
  for (const c of cands) { const k = who(c); (byWho.get(k) ?? byWho.set(k, []).get(k)!).push(c); }
  let unmatched = 0;
  for (const l of lines) {
    let found: Cand[] = [];
    const c = l.no ? byNo.get(l.no) : undefined;
    if (c) found = [c, ...(byWho.get(who(c)) ?? []).filter((x) => x.id !== c.id && kstDay(x.ordered_at) === kstDay(c.ordered_at))];
    else if (l.name && l.tel) found = byWho.get(`${l.name.trim()}|${l.tel}`) ?? []; // 주문번호가 없거나 못 찾으면 받는 분 이름+연락처로
    found = found.filter((x) => !hit.has(x.id));
    if (!found.length) { unmatched++; continue; }
    for (const x of found) hit.set(x.id, l.slip);
  }
  return { hit, unmatched };
}

export async function importLogenSlips(buf: ArrayBuffer): Promise<SlipResult> {
  const lines = await readSlips(buf);
  if (!lines.length) throw new Error("송장번호가 있는 줄이 없습니다. 로젠에서 송장 출력 후 엑셀저장한 파일을 올려주세요.");
  if (!adminEnabled()) return { total: lines.length, matched: 0, orders: 0, unmatched: lines.length, errors: ["목업 모드에서는 저장하지 않습니다."] };
  const db = createServiceClient();
  // 최근 30일 안의 출고 대기(결제완료·배송준비) 사방넷·뷰카 주문
  const since = new Date(Date.now() - 30 * 86400e3).toISOString();
  const cands: Cand[] = [];
  for (let from = 0; from < 20000; from += 1000) {
    const { data, error } = await db.from("channel_orders").select("id,channel,external_order_id,ordered_at,receiver_name,receiver_phone,items")
      .in("channel", ["sabangnet", "vuka"]).in("status", ["paid", "preparing"]).gte("ordered_at", since).order("id").range(from, from + 999);
    if (error) throw new Error("주문 조회 실패: " + error.message);
    cands.push(...((data as Cand[]) ?? []));
    if (!data || data.length < 1000) break;
  }
  const { hit, unmatched } = matchSlips(lines, cands);
  const errors: string[] = [];
  let orders = 0;
  for (const c of cands) {
    const slip = hit.get(c.id);
    if (!slip) continue;
    const items = (c.items ?? []).map((it) => ({ ...it, carrier: "로젠택배", tracking_no: slip, status_text: "배송중" }));
    const { error } = await db.from("channel_orders").update({ status: "shipped", status_code: "배송중", items, synced_at: new Date().toISOString() }).eq("id", c.id).in("status", ["paid", "preparing"]);
    if (error) errors.push(`${c.external_order_id}: ${error.message}`); else orders++;
  }
  if (unmatched) errors.unshift(`짝이 안 맞은 송장 ${unmatched}줄 (업무 시스템에 없는 주문이거나 이미 배송중)`);
  return { total: lines.length, matched: lines.length - unmatched, orders, unmatched, errors: errors.slice(0, 10) };
}
