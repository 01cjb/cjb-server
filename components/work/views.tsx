import { listAdminProducts, listCarriers, listContracts, listCustomers, listInvoices, listShipments } from "@/lib/admin/repo";
import { CONTRACT_TYPE, GRADE_NAME, INVOICE_STATUS, ORDER_STATUS, PRODUCT_STATUS, SHIP_STATUS, type OrderStatus, type ShipStatus } from "@/lib/admin/types";
import { adminEnabled } from "@/lib/auth";
import { day, dt, trackUrl, won } from "@/lib/fmt";
import type { Menu } from "@/lib/work/menus";
import type { WorkMe } from "@/lib/work/auth";
import { CHANNELS, STATUS_LABEL, channelColor, orderWhen, unifiedOrders, type UOrder } from "@/lib/channels/orders";
import { cafe24Config, getConnection, syncIfStale } from "@/lib/channels/cafe24";
import SyncButton from "./SyncButton";
import LogenPanel from "./LogenPanel";
import LogenExcel from "./LogenExcel";
import WaybillRequest from "./WaybillRequest";
import { dayCounts, waybillDay } from "@/lib/carriers/logen-excel";
import { listWaybills, logenConfig, waybillTargets } from "@/lib/carriers/logen";
import Pill from "@/components/admin/Pill";
import { DirectiveActions, DirectiveForm, DocDelete, DocUpload } from "./DocsForms";
import { DIRECTIVE_STATUS, TO_TEAMS, listDirectives, listDocs, listOrg, myBoxes, type Directive, DATED_BOX, listFolders } from "@/lib/work/docs";
import { USER_TEAMS } from "@/lib/work/menus";
import { Table, Tabs } from "@/components/admin/Table";
import { SKU_PAGE, SKU_STATUS, listSku } from "@/lib/work/sku";
import { VIP_STATUS, listVip } from "@/lib/work/vip";
import { VipActions } from "./VipActions";

// 메뉴별 화면 — 기존 쇼핑몰 DB를 조회 전용으로 보여줌 (수정은 이후 단계에서 메뉴별로 추가)
type P = { menu: Menu; q: Record<string, string | undefined>; me: WorkMe };

export const Low = 5; // 재고 부족 기준

// 주문 일시 칸: 엑셀로 올린 주문은 시각이 없으므로 날짜만 보여주고 「시각 없음」 표시
export function When({ o }: { o: Pick<UOrder, "orderedAt" | "noTime" | "orderDay"> }) {
  const w = orderWhen(o);
  return w ? <>{w.day}<span className="block text-[11px] text-neutral-400">시각 없음</span></> : <>{dt(o.orderedAt)}</>;
}

function Note({ children }: { children: React.ReactNode }) {
  return <p className="mb-4 rounded-lg border border-dashed border-neutral-300 bg-white px-3 py-2 text-xs text-neutral-500">{children}</p>;
}

export async function Tax({ q }: P) {
  const s = q.s ?? "all";
  const all = await listInvoices();
  const list = s === "all" ? all : all.filter((i) => i.status === s);
  return (
    <>
      <Note>쇼핑몰 주문에서 생성된 세금계산서입니다. 매입 세금계산서·부가세 신고 자료는 이카운트 연동 후 추가됩니다.</Note>
      <Tabs cur={s} items={[{ key: "all", label: "전체", href: "?s=all", count: all.length }, ...Object.entries(INVOICE_STATUS).map(([k, l]) => ({ key: k, label: l, href: `?s=${k}`, count: all.filter((i) => i.status === k).length }))]} />
      <Table head={["계산서번호", "주문", "공급받는자", "공급가액", "세액", "합계", "상태", "작성일"]} empty={!list.length}>
        {list.map((i) => (
          <tr key={i.id}><td className="font-mono text-xs">{i.invoice_no}</td><td className="font-mono text-xs">{i.order_no ?? "-"}</td><td>{i.buyer_company}<span className="block text-xs text-neutral-400">{i.buyer_biz_no}</span></td>
            <td className="tabular-nums">{won(i.supply_amount)}</td><td className="tabular-nums">{won(i.vat_amount)}</td><td className="tabular-nums font-medium">{won(i.total_amount)}</td>
            <td><Pill s={i.status} label={INVOICE_STATUS[i.status]} /></td><td className="text-xs text-neutral-500">{day(i.issue_date)}</td></tr>
        ))}
      </Table>
    </>
  );
}

export async function Revenue() {
  // 대시보드와 같은 기준: 전 채널 주문 중 입금대기·취소·반품을 뺀 금액. 달은 한국 날짜 기준
  const orders = (await unifiedOrders()).filter((o) => !["cancelled", "returned", "pending"].includes(o.status));
  const chs = Object.keys(CHANNELS);
  const by: Record<string, { n: number; sum: number; ch: Record<string, number> }> = {};
  for (const o of orders) {
    if (!o.orderedAt) continue;
    const m = new Date(o.orderedAt).toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" }).slice(0, 7);
    const r = (by[m] ??= { n: 0, sum: 0, ch: {} });
    r.n++; r.sum += o.total || 0; r.ch[o.channel] = (r.ch[o.channel] ?? 0) + (o.total || 0);
  }
  const rows = Object.entries(by).sort(([a], [b]) => b.localeCompare(a));
  return (
    <>
      <Note>전 채널(뷰티웰·카페24·사방넷·뷰카) 주문 기준 월별 매출입니다. 입금대기·취소·반품은 뺍니다. 대시보드의 「누적 매출」과 같은 기준입니다. 사방넷·뷰카는 엑셀을 올린 날(정산일) 기준으로 잡힙니다. 오프라인·도매 매출과 매출 전표는 이카운트 연동 후 합산됩니다.</Note>
      <Table head={["월", "주문 수", "매출 합계", ...chs.map((k) => CHANNELS[k])]} empty={!rows.length}>
        {rows.map(([m, r]) => <tr key={m}><td className="font-medium">{m}</td><td className="tabular-nums">{r.n}</td><td className="tabular-nums font-medium">{won(r.sum)}</td>{chs.map((k) => <td key={k} className="tabular-nums">{r.ch[k] ? won(r.ch[k]) : <span className="text-neutral-300">-</span>}</td>)}</tr>)}
      </Table>
    </>
  );
}

export async function Clients({ q }: P) {
  const [customers, contracts] = await Promise.all([listCustomers(q.q), listContracts()]);
  const biz = customers.filter((c) => c.role === "customer");
  return (
    <>
      <form className="mb-4 flex gap-2"><input name="q" defaultValue={q.q} placeholder="이름·상호·사업자번호 검색" className="w-72 max-w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm" /><button className="rounded-lg bg-neutral-900 px-3 text-sm text-white">검색</button></form>
      <h2 className="mb-2 text-sm font-semibold">고객사 ({biz.length})</h2>
      <Table head={["이름", "상호", "사업자번호", "등급", "주문", "누적 금액", "가입일"]} empty={!biz.length}>
        {biz.map((c) => (
          <tr key={c.id}><td className="font-medium">{c.name}<span className="block text-xs text-neutral-400">{c.phone ?? ""}</span></td><td>{c.company_name ?? c.salon_name ?? "-"}</td><td className="font-mono text-xs">{c.business_no ?? "-"}</td>
            <td><Pill s={c.grade_id} label={GRADE_NAME[c.grade_id]} /></td><td className="tabular-nums">{c.order_count ?? 0}</td><td className="tabular-nums">{won(c.order_total ?? 0)}</td><td className="text-xs text-neutral-500">{day(c.created_at)}</td></tr>
        ))}
      </Table>
      <h2 className="mb-2 mt-8 text-sm font-semibold">계약 ({contracts.length})</h2>
      <Table head={["계약번호", "상호", "유형", "기간", "할인율", "결제조건", "상태"]} empty={!contracts.length}>
        {contracts.map((c) => {
          const soon = c.end_date && c.status === "active" && new Date(c.end_date).getTime() - Date.now() < 30 * 86400_000;
          return (
            <tr key={c.id}><td className="font-mono text-xs">{c.contract_no}</td><td>{c.company_name}</td><td>{CONTRACT_TYPE[c.contract_type]}</td>
              <td className="text-xs">{day(c.start_date)} ~ {c.end_date ? day(c.end_date) : "무기한"}{soon && <span className="ml-1 text-rose-600">만료 임박</span>}</td>
              <td className="tabular-nums">{c.discount_rate}%</td><td className="text-xs">{c.payment_terms ?? "-"}</td><td><Pill s={c.status} /></td></tr>
          );
        })}
      </Table>
    </>
  );
}

export async function Store({ q }: P) {
  const s = q.s ?? "all";
  const all = await listAdminProducts();
  const list = (s === "all" ? all : all.filter((p) => p.status === s)).filter((p) => !q.q || p.name.includes(q.q));
  return (
    <>
      <Tabs cur={s} items={[{ key: "all", label: "전체", href: "?s=all", count: all.length }, ...Object.entries(PRODUCT_STATUS).map(([k, l]) => ({ key: k, label: l, href: `?s=${k}`, count: all.filter((p) => p.status === k).length }))]} />
      <Table head={["상품", "판매가", "VIP가", "재고", "표시", "상태"]} empty={!list.length}>
        {list.map((p) => (
          <tr key={p.id}><td className="font-medium">{p.name}<span className="block font-mono text-[11px] text-neutral-400">{p.sku ?? p.model_no ?? `#${p.id}`}</span></td>
            <td className="tabular-nums">{won(p.price)}</td><td className="tabular-nums">{won(p.salon_price)}</td><td className={`tabular-nums ${p.stock <= Low ? "font-semibold text-rose-600" : ""}`}>{p.stock}</td>
            <td className="text-xs text-neutral-500">{[p.is_best && "BEST", p.is_new && "NEW", p.is_timesale && "반짝", p.vip_only && "VIP"].filter(Boolean).join(" · ") || "-"}</td>
            <td><Pill s={p.status} label={PRODUCT_STATUS[p.status]} /></td></tr>
        ))}
      </Table>
    </>
  );
}

export async function Inventory() {
  const list = (await listAdminProducts()).filter((p) => p.status !== "cancelled").sort((a, b) => a.stock - b.stock);
  const low = list.filter((p) => p.stock <= Low).length;
  return (
    <>
      <Note>쇼핑몰 상품 재고(products.stock) 기준입니다. 창고·채널별 재고는 사방넷 연동 후 표시됩니다. 재고 {Low}개 이하 <b className="text-rose-600">{low}건</b></Note>
      <Table head={["상품", "재고", "상태"]} empty={!list.length}>
        {list.map((p) => (
          <tr key={p.id} className={p.stock <= Low ? "bg-rose-50/50" : ""}><td>{p.name}</td><td className={`tabular-nums font-semibold ${p.stock <= Low ? "text-rose-600" : ""}`}>{p.stock}</td><td><Pill s={p.status} label={PRODUCT_STATUS[p.status]} /></td></tr>
        ))}
      </Table>
    </>
  );
}

export async function Orders({ q }: P) {
  await syncIfStale(5); // 카페24: 마지막 수집 5분 지났으면 화면 열 때 자동 수집
  const s = q.s ?? "all", c = q.c ?? "all";
  // 날짜 지정: from~to (한국 날짜). 하나만 넣으면 그 하루. 비우면 전체 기간
  const isDay = (v?: string) => /^\d{4}-\d{2}-\d{2}$/.test(v ?? "");
  let from = isDay(q.from) ? q.from! : "", to = isDay(q.to) ? q.to! : "";
  if (from && !to) to = from;
  if (to && !from) from = to;
  if (from > to) [from, to] = [to, from];
  const kday = (iso: string) => (iso ? new Date(new Date(iso).getTime() + 9 * 3600e3).toISOString().slice(0, 10) : "");
  const every = await unifiedOrders();
  const all = from ? every.filter((o) => { const d = kday(o.orderedAt); return d >= from && d <= to; }) : every;
  const byCh = c === "all" ? all : all.filter((o) => o.channel === c);
  const list = s === "all" ? byCh : byCh.filter((o) => o.status === s);
  const qs = (k: string, v: string) => { const p = new URLSearchParams({ c, s }); if (from) { p.set("from", from); p.set("to", to); } p.set(k, v); return `?${p}`; };
  const today = kday(new Date().toISOString());
  const shift = (n: number) => new Date(Date.now() + 9 * 3600e3 + n * 86400e3).toISOString().slice(0, 10);
  const range = (a: string, b: string) => { const p = new URLSearchParams({ c, s }); if (a) { p.set("from", a); p.set("to", b); } return `?${p}`; };
  const quick: [string, string, string][] = [["오늘", today, today], ["어제", shift(-1), shift(-1)], ["최근 7일", shift(-6), today], ["이번 달", `${today.slice(0, 8)}01`, today], ["전체 기간", "", ""]];
  const sum = list.filter((o) => !["cancelled", "returned", "pending"].includes(o.status)).reduce((n, o) => n + (o.total || 0), 0);
  const conn = await getConnection();
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {[["all", "전체 채널"], ...Object.entries(CHANNELS)].map(([k, l]) => (
          <a key={k} href={qs("c", k)} className={`rounded-full px-3 py-1 text-sm ${c === k ? "bg-neutral-900 text-white" : "bg-white text-neutral-600 ring-1 ring-neutral-200"}`}>
            {l} <span className="text-xs opacity-60">{k === "all" ? all.length : all.filter((o) => o.channel === k).length}</span>
          </a>
        ))}
        <span className="ml-auto text-xs text-neutral-400">{conn ? `카페24 마지막 수집 ${dt(conn.last_sync_at)}${conn.last_sync_ok === false ? " · 실패" : ""}` : "카페24 미연결 — 판매채널 연동 메뉴에서 연결"}</span>
      </div>
      <form method="get" className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-neutral-200 bg-white px-3 py-2 text-sm">
        <input type="hidden" name="c" value={c} /><input type="hidden" name="s" value={s} />
        <span className="text-xs font-semibold text-neutral-500">날짜</span>
        <input type="date" name="from" defaultValue={from} className="rounded-lg border border-neutral-200 px-2 py-1 text-sm" />
        <span className="text-neutral-400">~</span>
        <input type="date" name="to" defaultValue={to} className="rounded-lg border border-neutral-200 px-2 py-1 text-sm" />
        <button className="rounded-lg bg-brand-600 px-3 py-1 text-sm font-semibold text-white">보기</button>
        <span className="mx-1 h-4 w-px bg-neutral-200" />
        {quick.map(([l, a, b]) => <a key={l} href={range(a, b)} className={`rounded-full px-2.5 py-1 text-xs ${from === a && to === b ? "bg-neutral-900 font-semibold text-white" : "text-neutral-600 ring-1 ring-neutral-200"}`}>{l}</a>)}
        <span className="ml-auto text-xs text-neutral-500">{from ? (from === to ? from : `${from} ~ ${to}`) : "전체 기간"} · {list.length}건 · 매출 {won(sum)}</span>
      </form>
      <Tabs cur={s} items={[{ key: "all", label: "전체", href: qs("s", "all"), count: byCh.length }, ...Object.entries(STATUS_LABEL).map(([k, l]) => ({ key: k, label: l, href: qs("s", k), count: byCh.filter((o) => o.status === k).length })).filter((t) => t.count || ["pending", "paid", "preparing", "shipped", "delivered", "cancelled"].includes(t.key))]} />
      <Table head={["채널", "주문번호", "주문자", "받는 분", "상품", "금액", "상태", "주문일시"]} empty={!list.length}>
        {list.map((o) => (
          <tr key={o.key}>
            <td className="whitespace-nowrap"><span className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ring-1 ${channelColor(o.channel)}`}>{CHANNELS[o.channel] ?? o.channel}</span><span className="block text-[11px] text-neutral-400">{o.place ?? ""}</span></td>
            <td className="font-mono text-xs">{o.orderNo}</td><td>{o.buyer ?? "-"}</td><td>{o.receiver ?? "-"}<span className="block text-xs text-neutral-400">{o.receiverPhone ?? ""}</span></td>
            <td className="max-w-[240px] text-xs">{o.items.length ? `${o.items[0].name}${o.items[0].option ? ` (${o.items[0].option})` : ""} × ${o.items[0].qty}${o.items.length > 1 ? ` 외 ${o.items.length - 1}건` : ""}` : "-"}</td>
            <td className="tabular-nums">{o.total ? won(o.total) : <span className="text-neutral-300">-</span>}</td>
            <td><Pill s={o.status} label={STATUS_LABEL[o.status] ?? o.status} />{o.statusText && o.channel !== "beautywell" && <span className="block text-[11px] text-neutral-400">{o.statusText}</span>}</td>
            <td className="text-xs text-neutral-500"><When o={o} /></td>
          </tr>
        ))}
      </Table>
    </>
  );
}

export async function Channels({ q, me }: P) {
  const cfg = !!cafe24Config(), conn = await getConnection(), live = adminEnabled();
  const refreshLeft = conn?.refresh_expires_at ? Math.round((new Date(conn.refresh_expires_at).getTime() - Date.now()) / 86400_000) : null;
  return (
    <div className="space-y-4">
      {q.error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{q.error}</p>}
      {q.connected && !q.error && <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">카페24 연결 완료 · 최근 90일 주문 {q.count ?? 0}건을 가져왔습니다.</p>}
      <section className="rounded-xl border border-neutral-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold">카페24 <span className="text-xs font-normal text-neutral-500">{process.env.CAFE24_MALL_ID ?? ""}</span></h2>
            <p className="mt-1 text-sm text-neutral-600">
              {!live ? "목업 모드 — 예시 주문 2건만 표시됩니다." : !cfg ? "카페24 앱 정보가 아직 등록되지 않았습니다." : conn?.connected_at ? <>연결됨 · {dt(conn.connected_at)}{refreshLeft != null && <span className="text-neutral-400"> · 자동 유지 {refreshLeft}일 남음(매일 갱신)</span>}</> : "앱 정보는 있음 · 아직 연결 전"}
            </p>
            {conn?.last_sync_at && <p className="mt-1 text-xs text-neutral-500">마지막 수집 {dt(conn.last_sync_at)} · {conn.last_sync_ok ? `${conn.last_sync_count ?? 0}건` : <span className="text-rose-600">실패: {conn.last_error}</span>}</p>}
          </div>
          <div className="flex gap-2">
            {cfg && me.is_owner && <a href="/api/integrations/cafe24/connect" className="rounded-lg border border-neutral-300 px-3 py-2 text-sm">{conn?.connected_at ? "다시 연결" : "카페24 연결"}</a>}
            {cfg && conn?.connected_at && <SyncButton />}
          </div>
        </div>
      </section>
      <section className="rounded-xl border border-dashed border-neutral-300 bg-white p-5 text-sm text-neutral-600">
        <h3 className="mb-2 font-semibold text-neutral-800">동작 방식</h3>
        <ul className="list-disc space-y-1 pl-5">
          <li>카페24 주문은 <b>읽기 전용</b>으로 가져옵니다. 카페24 쪽 데이터는 바뀌지 않습니다.</li>
          <li>「주문」 화면을 열 때 마지막 수집이 5분 지났으면 자동으로 최근 14일 주문을 다시 가져와 상태 변경도 반영합니다. 매일 09:30에도 자동 수집합니다.</li>
          <li>처음 연결할 때 최근 90일 주문을 가져옵니다.</li>
          <li>스마트스토어·쿠팡 등은 사방넷 연동 후 같은 화면에 추가됩니다.</li>
        </ul>
      </section>
    </div>
  );
}

export async function Shipping({ q }: P) {
  const s = q.s ?? "all";
  const [all, uo] = await Promise.all([listShipments(), unifiedOrders()]);
  const list = s === "all" ? all : all.filter((x) => x.status === s);
  const shippedAll = uo.filter((o) => o.status === "shipped").length;
  return (
    <>
      <Note>이 화면은 <b>자사몰(뷰티웰) 배송만</b> 보여줍니다. 카페24·사방넷·뷰카를 합친 전 채널 「배송중」은 {shippedAll}건이며 <a href="/work/m/orders?s=shipped" className="font-semibold text-brand-700 underline">주문 화면</a>에서 볼 수 있습니다. (대시보드 「배송중」 숫자와 같은 기준)</Note>
      <Tabs cur={s} items={[{ key: "all", label: "전체", href: "?s=all", count: all.length }, ...(Object.keys(SHIP_STATUS) as ShipStatus[]).map((k) => ({ key: k, label: SHIP_STATUS[k], href: `?s=${k}`, count: all.filter((x) => x.status === k).length }))]} />
      <Table head={["주문번호", "받는 분", "상태", "출고", "배송완료"]} empty={!list.length}>
        {list.map((x) => <tr key={x.id}><td className="font-mono text-xs">{x.order_no ?? "-"}</td><td>{x.receiver_name ?? "-"}</td><td><Pill s={x.status} label={SHIP_STATUS[x.status]} /></td><td className="text-xs">{dt(x.shipped_at)}</td><td className="text-xs">{dt(x.delivered_at)}</td></tr>)}
      </Table>
    </>
  );
}

export async function Waybill({ q }: P) {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(q.d ?? "") ? q.d! : new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  const [list, carriers, targets, rows, day] = await Promise.all([listShipments(), listCarriers(), waybillTargets(), listWaybills(), waybillDay(date)]);
  const lc = logenConfig();
  const cname = (c: string | null) => carriers.find((x) => x.code === c);
  const missing = list.filter((x) => !x.tracking_no).length;
  return (
    <>
      <WaybillRequest date={date} />
      <LogenExcel date={date} counts={dayCounts(day)} />
      <LogenPanel ready={lc.ready} missing={lc.missing} env={lc.env} mock={!adminEnabled()} rows={rows} date={date}
        targets={targets.filter((o) => (o.orderedAt ? new Date(new Date(o.orderedAt).getTime() + 9 * 3600e3).toISOString().slice(0, 10) : "") === date).map((o) => ({ key: o.key, channel: o.channel, orderNo: o.orderNo, receiver: o.receiver ?? o.buyer, address: o.address ?? null,
          item: o.items.length > 1 ? `${o.items[0]?.name} 외 ${o.items.length - 1}건` : o.items[0]?.name ?? "", orderedAt: o.orderedAt, noTimeDay: orderWhen(o)?.day ?? null }))} />
      <h2 className="mb-2 text-base font-bold">뷰티웰 배송 송장</h2>
      <Note>송장번호 미입력 <b className="text-rose-600">{missing}건</b>.</Note>
      <Table head={["주문번호", "받는 분", "택배사", "송장번호", "조회", "상태"]} empty={!list.length}>
        {list.map((x) => {
          const c = cname(x.carrier_code), url = trackUrl(c?.tracking_url, x.tracking_no);
          return (
            <tr key={x.id}><td className="font-mono text-xs">{x.order_no ?? "-"}</td><td>{x.receiver_name ?? "-"}</td><td>{c?.name ?? "-"}</td>
              <td className="font-mono text-xs">{x.tracking_no ?? <span className="text-rose-600">미입력</span>}</td>
              <td>{url ? <a href={url} target="_blank" rel="noreferrer" className="text-xs text-brand-700 underline">조회</a> : "-"}</td><td><Pill s={x.status} label={SHIP_STATUS[x.status]} /></td></tr>
          );
        })}
      </Table>
    </>
  );
}

function Links({ items }: { items: [string, string, string][] }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {items.map(([t, d, h]) => (
        <a key={h} href={h} target="_blank" rel="noreferrer" className="rounded-xl border border-neutral-200 bg-white p-4 hover:border-brand-300">
          <p className="font-semibold">{t} ↗</p><p className="mt-1 text-xs text-neutral-500">{d}</p>
        </a>
      ))}
    </div>
  );
}

export function Frontend() {
  return (
    <>
      <Note>Next.js 15 + Tailwind 4 · Vercel(서울 icn1) 배포 · PWA/Capacitor 하이브리드 앱</Note>
      <Links items={[
        ["운영 사이트", "cjb-server.vercel.app", "https://cjb-server.vercel.app"],
        ["Vercel 배포 기록", "배포·미리보기·로그", "https://vercel.com/cjb10/cjb-server"],
        ["GitHub 저장소", "01cjb/cjb-server", "https://github.com/01cjb/cjb-server"],
      ]} />
    </>
  );
}

export async function Backend() {
  const env = [
    ["Supabase URL", !!process.env.NEXT_PUBLIC_SUPABASE_URL], ["Supabase anon 키", !!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY],
    ["Supabase 서버 키", !!process.env.SUPABASE_SERVICE_ROLE_KEY], ["Claude API", !!process.env.ANTHROPIC_API_KEY], ["Gemini API", !!process.env.GEMINI_API_KEY], ["Cron 보호키", !!process.env.CRON_SECRET],
  ] as const;
  return (
    <>
      <Note>DB 모드: {adminEnabled() ? "운영 DB 연결" : "목업(키 없음)"} · DB 변경은 supabase/migrations 파일 → PR → 머지 시 자동 적용</Note>
      <div className="mb-6 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {env.map(([k, ok]) => <div key={k} className="rounded-lg border border-neutral-200 bg-white p-3"><p className="text-xs text-neutral-500">{k}</p><p className={`mt-1 text-sm font-semibold ${ok ? "text-emerald-600" : "text-rose-600"}`}>{ok ? "설정됨" : "없음"}</p></div>)}
      </div>
      <Links items={[
        ["GitHub Actions", "점검 → DB 마이그레이션 → 배포 파이프라인", "https://github.com/01cjb/cjb-server/actions"],
        ["Supabase 대시보드", "beauty_well_project", "https://supabase.com/dashboard/project/sforkxsrudzidwdjoisw"],
        ["DB 마이그레이션 기록", "적용된 migrations", "https://supabase.com/dashboard/project/sforkxsrudzidwdjoisw/database/migrations"],
        ["상태 점검 API", "/api/health", "/api/health"],
      ]} />
    </>
  );
}

const PLANS: Record<string, string[]> = {
  accounting: ["전표 조회(일반·매입·매출)", "계정과목별 잔액", "월 결산 요약"],
  hr: ["인사카드(입사일·부서·직책·연락처)", "입·퇴사 이력", "근태·휴가"],
  labor: ["월 급여 대장", "4대보험 취득·상실", "근로계약서 보관"],
  purchase: ["매입처 목록", "매입 전표·세금계산서", "지급 예정·완료"],
  ledger: ["거래처별 원장(잔액·미수·미지급)", "계정별 원장", "기간별 조회·엑셀 내보내기"],
  design: ["메인 배너·기획전 관리", "상세페이지 이미지 자산", "디자인 요청·작업 현황"],
  marketing: ["채널별 수신동의 현황", "카카오 알림톡·문자 캠페인 발송", "캠페인 성과"],
  payments: ["토스페이먼츠 결제 내역(카드·간편결제·계좌이체·가상계좌)", "주문 취소·부분 환불", "가상계좌 입금 확인·정산 예정액"],
  "salon-cert": ["미용사 인증 신청 목록(매장·이름·연락처)", "면허증·사업자등록증 서류 확인", "승인(VIP가 적용)·반려와 결과 알림", "VIP 해제 이력"],
  cs: ["1:1 문의 목록(유형·주문번호·답변 상태)", "답변 작성과 답변 알림", "자주 묻는 질문(FAQ) 관리"],
  coupons: ["쿠폰 만들기(정률·정액·카테고리·최소 금액·기간)", "쿠폰 발급·다운로드 현황", "포인트 적립률·지급·차감 내역"],
  events: ["이벤트·기획전 등록(배너·기간·대상 상품)", "진행·예정·종료 현황", "이벤트별 매출"],
  notices: ["공지사항 등록·수정", "앱 알림 보내기(전체·회원 등급별)", "발송 내역"],
  reorder: ["상품별 재구매 주기 설정", "재주문 알림 대상 원장님 목록", "알림 후 재주문 전환율"],
  reviews: ["상품 리뷰 목록·별점", "부적절한 리뷰 숨김", "리뷰 포인트 지급"],
};

export function Soon({ menu }: P) {
  return (
    <div className="rounded-xl border border-neutral-200 bg-white p-6">
      <p className="text-sm text-neutral-600">{menu.desc}</p>
      {menu.source && <p className="mt-2 inline-block rounded-full bg-indigo-50 px-2.5 py-1 text-xs text-indigo-700">데이터 원천: {menu.source} — 보고서 정리 후 연동</p>}
      <h2 className="mt-6 mb-2 text-sm font-semibold">예정 기능</h2>
      <ul className="list-disc space-y-1 pl-5 text-sm text-neutral-700">{(PLANS[menu.key] ?? []).map((t) => <li key={t}>{t}</li>)}</ul>
    </div>
  );
}

// ---------- 서류 보관함 · 지시함 · 조직도 · 기술 AI ----------
const kb = (n: number | null) => (n == null ? "" : n >= 1048576 ? `${(n / 1048576).toFixed(1)}MB` : `${Math.max(1, Math.round(n / 1024))}KB`);
const TO_LABEL = Object.fromEntries(TO_TEAMS.map((t) => [t.key, t.label])) as Record<string, string>;
const STATUS_TONE: Record<string, string> = { open: "bg-amber-50 text-amber-700", doing: "bg-sky-50 text-sky-700", done: "bg-emerald-50 text-emerald-700" };

function DirectiveList({ list, empty }: { list: Directive[]; empty: string }) {
  if (!list.length) return <p className="rounded-xl border border-dashed border-neutral-200 bg-white p-6 text-center text-sm text-neutral-500">{empty}</p>;
  return (
    <ul className="space-y-2">
      {list.map((d) => (
        <li key={d.id} className="rounded-xl border border-neutral-200 bg-white p-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${STATUS_TONE[d.status]}`}>{DIRECTIVE_STATUS[d.status]}</span>
            <p className="font-semibold">{d.title}</p>
            {d.due_date && <span className="text-xs text-neutral-500">기한 {d.due_date}</span>}
          </div>
          <p className="mt-1 text-xs text-neutral-500">{d.from_name ?? "-"} → {TO_LABEL[d.to_team] ?? d.to_team}{d.to_name ? ` · ${d.to_name}` : ""} · {dt(d.created_at)}</p>
          {d.body && <p className="mt-2 whitespace-pre-wrap text-sm text-neutral-700">{d.body}</p>}
          {d.result && <p className="mt-2 whitespace-pre-wrap rounded-lg bg-neutral-50 p-3 text-sm text-neutral-700"><span className="mr-1 text-xs font-semibold text-neutral-500">결과 보고</span>{d.result}</p>}
          <div className="mt-3"><DirectiveActions id={d.id} status={d.status} result={d.result} /></div>
        </li>
      ))}
    </ul>
  );
}

// 서류 보관함: 첫 화면은 폴더 목록, 폴더를 누르면 그 안의 서류가 보임
function Folder({ href, label, sub, tone }: { href: string; label: string; sub: string; tone?: string }) {
  return (
    <a href={href} className="group flex items-center gap-4 rounded-2xl border border-neutral-200 bg-white p-5 transition hover:border-brand-400 hover:shadow-sm">
      <svg viewBox="0 0 48 40" className={`h-12 w-14 shrink-0 ${tone ?? "text-amber-400"}`} fill="currentColor" aria-hidden><path d="M4 6a4 4 0 0 1 4-4h10.3a4 4 0 0 1 2.9 1.2L24.6 7H40a4 4 0 0 1 4 4v3H4V6Z" opacity=".7" /><rect x="2" y="11" width="44" height="27" rx="4" /></svg>
      <span className="min-w-0"><span className="block truncate font-semibold group-hover:text-brand-700">{label}</span><span className="block text-xs text-neutral-500">{sub}</span></span>
    </a>
  );
}
const Crumb = ({ label }: { label: string }) => (
  <p className="mb-4 flex items-center gap-2 text-sm"><a href="/work/m/docs" className="rounded-lg px-2 py-1 font-semibold text-brand-700 ring-1 ring-brand-200 hover:bg-brand-50">‹ 서류 보관함</a><span className="text-neutral-400">/</span><span className="font-semibold">{label}</span></p>
);

export async function Docs({ q, me }: P) {
  const boxes = myBoxes(me);
  const cur = q.box === "directive" || boxes.some((b) => b.key === q.box) ? q.box! : "";
  if (!cur) {
    const [counts, dirs] = await Promise.all([Promise.all(boxes.map((b) => listDocs(me, b.key).then((l) => l.length))), listDirectives(me)]);
    const open = dirs.filter((d) => d.status !== "done").length;
    return (
      <>
        <Note>폴더를 누르면 그 안의 서류가 보입니다. 자기 부서 폴더만 보이고, 대표는 전체를 봅니다.</Note>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {boxes.map((b, i) => <Folder key={b.key} href={`/work/m/docs?box=${b.key}`} label={b.label} sub={`서류 ${counts[i]}건`} tone={b.key === DATED_BOX ? "text-pink-400" : undefined} />)}
          <Folder href="/work/m/docs?box=directive" label="지시함" sub={`진행 중 ${open}건 · 전체 ${dirs.length}건`} tone="text-sky-400" />
        </div>
      </>
    );
  }
  if (cur === "directive") {
    const [list, org] = await Promise.all([listDirectives(me), listOrg()]);
    return (
      <>
        <Crumb label="지시함" />
        <Note>지시를 내리면 받는 부서 사람들이 여기서 확인하고, 진행 상태와 결과를 남깁니다. 내가 보낸 지시와 우리 부서가 받은 지시만 보입니다(대표는 전체).</Note>
        <div className="mb-4"><DirectiveForm teams={TO_TEAMS} users={org.map((u) => ({ id: u.id, name: u.name, team: u.team }))} /></div>
        <DirectiveList list={list} empty="아직 지시가 없습니다." />
      </>
    );
  }
  const label = boxes.find((b) => b.key === cur)?.label ?? "서류";
  // 날짜별 보관함(정산 파일 서류): 폴더 → 날짜 폴더 → 파일
  const dated = cur === DATED_BOX;
  const sub = dated && (/^\d{4}-\d{2}-\d{2}$/.test(q.d ?? "") || q.d === "날짜 없음") ? q.d! : "";
  if (dated && !sub) {
    const folders = await listFolders(me, cur);
    return (
      <>
        <Crumb label={label} />
        <Note>날짜 폴더를 누르면 그날 정산 파일(정산·뷰카·본사)이 보입니다. 자동 정산이 끝나면 그날 폴더에 파일이 들어갑니다. 고객 이름·주소가 든 파일이라 대표와 주문·송장 메뉴 권한이 있는 직원만 봅니다.</Note>
        <div className="mb-4"><DocUpload box={cur} boxLabel={label} dated /></div>
        {folders.length ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {folders.map((f) => <Folder key={f.folder} href={`/work/m/docs?box=${cur}&d=${encodeURIComponent(f.folder)}`} label={f.folder} sub={`파일 ${f.count}개`} tone="text-pink-300" />)}
          </div>
        ) : <p className="rounded-xl border border-dashed border-neutral-300 bg-white p-6 text-sm text-neutral-500">아직 보관된 정산 파일이 없습니다.</p>}
      </>
    );
  }
  const list = await listDocs(me, cur, sub || undefined);
  return (
    <>
      <Crumb label={sub ? `${label} › ${sub}` : label} />
      {sub && <p className="-mt-2 mb-3 text-xs"><a href={`/work/m/docs?box=${cur}`} className="text-brand-700 underline">← 날짜 폴더 목록</a></p>}
      <div className="mb-4"><DocUpload box={cur} boxLabel={sub ? `${sub} 폴더` : label} folder={sub && sub !== "날짜 없음" ? sub : undefined} dated={dated} /></div>
      <Table head={["제목", "첨부", "올린 사람", "올린 날", ""]} empty={!list.length}>
        {list.map((d) => (
          <tr key={d.id}>
            <td><p className="font-medium">{d.title}</p>{d.body && <p className="mt-0.5 whitespace-pre-wrap text-xs text-neutral-500">{d.body}</p>}</td>
            <td className="text-xs">
              {d.file_name && <a href={`/api/work/docs/${d.id}`} className="block text-brand-700 underline">{d.file_name} <span className="text-neutral-400">{kb(d.file_size)}</span></a>}
              {d.link_url && <a href={d.link_url} target="_blank" rel="noopener noreferrer" className="block text-brand-700 underline">링크 열기 ↗</a>}
              {!d.file_name && !d.link_url && <span className="text-neutral-400">-</span>}
            </td>
            <td className="text-xs">{d.created_by_name ?? "-"}</td>
            <td className="text-xs whitespace-nowrap">{day(d.created_at)}</td>
            <td>{(me.is_owner || d.created_by === me.id) && <DocDelete id={d.id} />}</td>
          </tr>
        ))}
      </Table>
    </>
  );
}

export async function Org() {
  const users = await listOrg();
  const owners = users.filter((u) => u.is_owner);
  const of = (k: string) => users.filter((u) => !u.is_owner && (u.team === k || (k === "design" && u.team === "dev")));
  const Card = ({ name, sub, tone }: { name: string; sub: string; tone?: string }) => (
    <div className={`rounded-lg border px-3 py-2 text-center ${tone ?? "border-neutral-200 bg-white"}`}><p className="text-sm font-semibold">{name}</p><p className="text-[11px] text-neutral-500">{sub}</p></div>
  );
  return (
    <>
      <Note>직원 등록(사용자·권한) 내용으로 자동으로 그려집니다. 부서나 직책을 바꾸려면 대표가 「사용자·권한」에서 수정하세요.</Note>
      <div className="rounded-xl border border-neutral-200 bg-white p-6">
        <div className="mx-auto flex max-w-xs flex-col items-center gap-2">
          {owners.length ? owners.map((u) => <Card key={u.id} name={u.name} sub={u.position ?? "대표"} tone="border-brand-300 bg-brand-50" />) : <Card name="대표" sub="미등록" />}
        </div>
        <div className="mx-auto my-4 h-6 w-px bg-neutral-300" />
        <div className="grid gap-4 border-t border-neutral-300 pt-4 md:grid-cols-2 lg:grid-cols-5">
          {USER_TEAMS.map((t) => (
            <div key={t.key}>
              <p className="mb-2 rounded-lg bg-neutral-800 px-2 py-1.5 text-center text-xs font-semibold text-white">{t.label}</p>
              <div className="space-y-1.5">
                {of(t.key).map((u) => <Card key={u.id} name={u.name} sub={u.position ?? "-"} />)}
                {!of(t.key).length && <p className="rounded-lg border border-dashed border-neutral-200 py-2 text-center text-xs text-neutral-400">담당자 없음</p>}
              </div>
            </div>
          ))}
          <div>
            <p className="mb-2 rounded-lg bg-indigo-700 px-2 py-1.5 text-center text-xs font-semibold text-white">기술 AI</p>
            <div className="space-y-1.5">
              <Card name="Claude" sub="PM · 개발·자동화" tone="border-indigo-200 bg-indigo-50" />
              <Card name="미니 (Mini)" sub="AI 비서 · 업무 보고" tone="border-indigo-200 bg-indigo-50" />
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

export async function TechAi({ me }: P) {
  const list = await listDocs(me, "tech");
  return (
    <>
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        {[["PM", "Claude"], ["맡은 일", "개발 · 자동화 · 점검"], ["기술 서류", `${list.length}건`]].map(([k, v]) => (
          <div key={k} className="rounded-xl border border-neutral-200 bg-white p-4"><p className="text-xs text-neutral-500">{k}</p><p className="mt-1 text-lg font-semibold">{v}</p></div>
        ))}
      </div>
      <Note>보안 점검 보고서, 연동 안내서, 전체 코드 문서처럼 기술 관련 서류를 모아 두는 곳입니다. 전 직원이 볼 수 있습니다.</Note>
      <div className="mb-4"><DocUpload box="tech" boxLabel="기술 AI 서류" /></div>
      <Table head={["제목", "첨부", "올린 사람", "올린 날", ""]} empty={!list.length}>
        {list.map((d) => (
          <tr key={d.id}>
            <td><p className="font-medium">{d.title}</p>{d.body && <p className="mt-0.5 whitespace-pre-wrap text-xs text-neutral-500">{d.body}</p>}</td>
            <td className="text-xs">
              {d.file_name && <a href={`/api/work/docs/${d.id}`} className="block text-brand-700 underline">{d.file_name} <span className="text-neutral-400">{kb(d.file_size)}</span></a>}
              {d.link_url && <a href={d.link_url} target="_blank" rel="noopener noreferrer" className="block text-brand-700 underline">링크 열기 ↗</a>}
            </td>
            <td className="text-xs">{d.created_by_name ?? "-"}</td>
            <td className="text-xs whitespace-nowrap">{day(d.created_at)}</td>
            <td>{(me.is_owner || d.created_by === me.id) && <DocDelete id={d.id} />}</td>
          </tr>
        ))}
      </Table>
    </>
  );
}

// 상품 DB — 전체 상품 SKU 목록 (조회 전용). 쇼핑몰에 올라간 상품과는 별개인 사내 표
export async function Sku({ q }: P) {
  const s = q.s && SKU_STATUS[q.s] ? q.s : "all";
  const r = await listSku({ q: q.q, status: s === "all" ? undefined : s, page: Number(q.p) || 1 });
  const qs = (o: { s?: string; p?: number }) => `?${new URLSearchParams({ s: o.s ?? s, ...(r.q ? { q: r.q } : {}), ...(o.p && o.p > 1 ? { p: String(o.p) } : {}) })}`;
  const pages = Math.max(1, Math.ceil(r.total / SKU_PAGE));
  const tone: Record<string, string> = { on: "bg-emerald-50 text-emerald-700", off: "bg-neutral-100 text-neutral-500", soldout: "bg-rose-50 text-rose-600" };
  return (
    <>
      <Note>전체 상품 SKU 목록입니다 (상품번호 · 이카운트 코드 · 판매가). 쇼핑몰(뷰티웰)에 올라간 상품과는 별개인 사내 조회용이며, 여기 있다고 쇼핑몰에 보이지는 않습니다.</Note>
      <form className="mb-4 flex gap-2" action="">
        <input type="hidden" name="s" value={s} />
        <input name="q" defaultValue={r.q} placeholder="상품명 · 상품번호 · 이카운트 코드로 찾기" className="w-full max-w-md rounded-lg border border-neutral-300 px-3 py-2 text-sm" />
        <button className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white">찾기</button>
        {r.q && <a href={`?s=${s}`} className="rounded-lg px-3 py-2 text-sm text-neutral-500 ring-1 ring-neutral-200">지우기</a>}
      </form>
      <Tabs cur={s} items={[{ key: "all", label: "전체", href: qs({ s: "all" }), count: r.counts.all }, ...Object.entries(SKU_STATUS).map(([k, l]) => ({ key: k, label: l, href: qs({ s: k }), count: r.counts[k] ?? 0 }))]} />
      <Table head={["상품명", "상품번호", "이카운트 코드", "이카운트 품목명", "판매가", "할인가", "상태"]} empty={!r.list.length}>
        {r.list.map((x) => (
          <tr key={x.id}><td className="font-medium">{x.name}</td>
            <td className="font-mono text-xs text-neutral-500">{x.product_no}</td><td className="font-mono text-xs">{x.ecount_code ?? "-"}</td>
            <td className="text-xs text-neutral-500">{x.ecount_name ?? "-"}</td>
            <td className="tabular-nums">{won(x.price)}</td><td className="tabular-nums">{won(x.discount_price)}</td>
            <td><span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${tone[x.sale_status] ?? ""}`}>{SKU_STATUS[x.sale_status] ?? x.sale_status}</span></td></tr>
        ))}
      </Table>
      <div className="mt-4 flex items-center justify-between text-sm text-neutral-500">
        <span>{r.total.toLocaleString("ko-KR")}건 중 {r.total ? (r.page - 1) * SKU_PAGE + 1 : 0}~{Math.min(r.page * SKU_PAGE, r.total)}</span>
        <span className="flex items-center gap-2">
          {r.page > 1 && <a href={qs({ p: r.page - 1 })} className="rounded-lg px-3 py-1.5 ring-1 ring-neutral-200">‹ 이전</a>}
          <span>{r.page} / {pages}</span>
          {r.page < pages && <a href={qs({ p: r.page + 1 })} className="rounded-lg px-3 py-1.5 ring-1 ring-neutral-200">다음 ›</a>}
        </span>
      </div>
    </>
  );
}

// VIP 인증(미용사) — 쇼핑몰 미니에서 들어온 인증 요청을 확인하고 승인·반려
export async function SalonCert({ q }: P) {
  const s = q.s && VIP_STATUS[q.s] ? q.s : "pending";
  const { list, counts } = await listVip(s === "all" ? undefined : s);
  const qs = (k: string) => `?s=${k}`;
  const tone: Record<string, string> = { pending: "bg-amber-50 text-amber-700", approved: "bg-emerald-50 text-emerald-700", rejected: "bg-rose-50 text-rose-600" };
  return (
    <>
      <Note>쇼핑몰 「미니」의 💜 VIP 인증 요청이 여기로 들어옵니다. 면허증 사진을 확인하고 승인하면, 로그인 회원은 등급이 미용실회원(VIP가)으로 바뀝니다. 비로그인 신청은 뷰티웰 아이디로 회원을 찾아 처리하세요.</Note>
      <Tabs cur={s} items={[
        { key: "pending", label: "대기", href: qs("pending"), count: counts.pending },
        { key: "approved", label: "승인", href: qs("approved"), count: counts.approved },
        { key: "rejected", label: "반려", href: qs("rejected"), count: counts.rejected },
        { key: "all", label: "전체", href: qs("all"), count: counts.all },
      ]} />
      <Table head={["신청일", "성함", "뷰티웰 아이디", "매장명", "웰리케어", "면허증", "상태 · 처리"]} empty={!list.length}>
        {list.map((r) => (
          <tr key={r.id}>
            <td className="whitespace-nowrap text-xs text-neutral-500">{day(r.created_at)}</td>
            <td className="font-medium">{r.name}{r.phone ? <span className="block text-[11px] text-neutral-400">{r.phone}</span> : null}</td>
            <td className="font-mono text-xs">{r.bw_id}</td>
            <td className="text-sm">{r.salon_name}</td>
            <td className="text-xs">{r.welly ? "사용" : "미사용"}</td>
            <td>{r.license_url ? <a href={r.license_url} target="_blank" rel="noreferrer" className="text-xs font-semibold text-brand-700 underline">사진 보기</a> : <span className="text-xs text-neutral-400">없음</span>}</td>
            <td>{r.status === "pending" ? <VipActions id={r.id} status={r.status} /> : <div className="flex flex-col items-end gap-0.5"><span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${tone[r.status]}`}>{VIP_STATUS[r.status]}</span>{r.memo ? <span className="text-[11px] text-neutral-400">{r.memo}</span> : null}{r.handled_by ? <span className="text-[11px] text-neutral-400">{r.handled_by}</span> : null}</div>}</td>
          </tr>
        ))}
      </Table>
    </>
  );
}

export const VIEWS: Record<string, (p: P) => React.ReactNode | Promise<React.ReactNode>> = {
  sku: Sku, docs: Docs, org: Org, "tech-ai": TechAi, tax: Tax, revenue: Revenue, clients: Clients, store: Store, inventory: Inventory, orders: Orders, shipping: Shipping, waybill: Waybill, frontend: Frontend, backend: Backend, channels: Channels, "salon-cert": SalonCert,
};
