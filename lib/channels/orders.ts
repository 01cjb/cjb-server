import "server-only";
import { adminEnabled, createServiceClient } from "@/lib/auth";
import { listOrders } from "@/lib/admin/repo";

// 업무 시스템용 통합 주문 목록: 뷰티웰(자사몰) + 외부 채널(카페24, 사방넷 엑셀 …)

export const CHANNELS: Record<string, string> = { beautywell: "뷰티웰", cafe24: "카페24", sabangnet: "사방넷", vuka: "뷰카" };
// 채널별 색 (표의 채널 표시·탭에서 같이 씀)
export const CHANNEL_COLOR: Record<string, string> = {
  beautywell: "bg-brand-50 text-brand-700 ring-brand-200", cafe24: "bg-sky-50 text-sky-700 ring-sky-200",
  sabangnet: "bg-amber-50 text-amber-800 ring-amber-200", vuka: "bg-emerald-50 text-emerald-700 ring-emerald-200",
};
export const channelColor = (c: string) => CHANNEL_COLOR[c] ?? "bg-neutral-100 text-neutral-600 ring-neutral-200";
export const STATUS_LABEL: Record<string, string> = {
  pending: "입금대기", paid: "결제완료", preparing: "배송준비", shipped: "배송중", delivered: "배송완료",
  cancelled: "취소", returned: "반품", exchanged: "교환",
};

export type UOrder = {
  key: string; channel: string; orderNo: string; place: string | null; buyer: string | null; receiver: string | null; receiverPhone: string | null; address?: string | null;
  zipcode?: string | null; addressOnly?: string | null; message?: string | null;
  total: number; status: string; statusText: string | null; orderedAt: string; items: { name: string; option?: string | null; qty: number }[];
  invoiceRequested?: boolean; tracking?: { carrier: string | null; no: string | null }[];
  // 엑셀로 올린 주문(사방넷·뷰카)은 주문 시각이 없음. orderedAt 은 날짜를 맞추기 위한 값일 뿐이라 시각을 보여주면 안 됨
  noTime?: boolean; orderDay?: string | null;
};

// 화면에 보여줄 주문 일시: 시각이 없는 주문은 날짜만 + 「시각 없음」. 뷰카는 뷰카에 찍힌 실제 주문일을 보여줌
const kstDate = (iso: string) => (iso ? new Date(new Date(iso).getTime() + 9 * 3600e3).toISOString().slice(0, 10) : "");
export function orderWhen(o: Pick<UOrder, "orderedAt" | "noTime" | "orderDay">): { day: string; noTime: boolean } | null {
  if (!o.noTime) return null;
  return { day: o.orderDay || kstDate(o.orderedAt) || "-", noTime: true };
}

type Row = {
  id: number; channel: string; external_order_id: string; order_place: string | null; ordered_at: string | null; status: string; status_code: string | null;
  buyer_name: string | null; receiver_name: string | null; receiver_phone: string | null; zipcode?: string | null; address?: string | null; shipping_message?: string | null; total_amount: string | number | null;
  items: { name: string; option?: string | null; qty: number; status_text?: string | null; carrier?: string | null; tracking_no?: string | null }[];
  src?: string | null; order_day?: string | null;
};

const MOCK: Row[] = [
  { id: -1, channel: "cafe24", external_order_id: "20261112-0000021", order_place: "PC쇼핑몰", ordered_at: "2026-11-12T01:10:00Z", status: "paid", status_code: "N10", buyer_name: "예시고객A", receiver_name: "예시고객A", receiver_phone: "010-1111-2222", zipcode: "06236", address: "서울 강남구 테헤란로 123 (예시)", total_amount: 45000, items: [{ name: "(예시) 로레알 세리 엑스퍼트 샴푸 1500ml", qty: 1, status_text: "상품준비중" }] },
  { id: -2, channel: "cafe24", external_order_id: "20261111-0000017", order_place: "네이버페이", ordered_at: "2026-11-11T05:40:00Z", status: "shipped", status_code: "N30", buyer_name: "예시미용실", receiver_name: "예시미용실", receiver_phone: "010-3333-4444", zipcode: "48058", address: "부산 해운대구 센텀중앙로 45 (예시)", total_amount: 128000, items: [{ name: "(예시) 펌제 세트", qty: 4, status_text: "배송중", carrier: "CJ대한통운", tracking_no: "000000000000" }] },
];

// 목업 모드: 엑셀로 올린 사방넷 주문을 메모리에 보관
const g = globalThis as unknown as { __mockChannelRows?: Row[] };
export const mockChannelRows = () => (g.__mockChannelRows ??= []);

// Supabase 는 한 번에 1,000줄까지만 돌려줌 → 1,000줄씩 끝까지 나눠서 가져옴
const PAGE = 1000, MAX_ROWS = 50000;
async function channelRows(): Promise<Row[]> {
  if (!adminEnabled()) return [...mockChannelRows(), ...MOCK];
  const db = createServiceClient();
  const out: Row[] = [];
  for (let from = 0; from < MAX_ROWS; from += PAGE) {
    const { data, error } = await db.from("channel_orders")
      .select("id,channel,external_order_id,order_place,ordered_at,status,status_code,buyer_name,receiver_name,receiver_phone,zipcode,address,shipping_message,total_amount,items,src:raw->>source,order_day:raw->>order_day")
      .order("ordered_at", { ascending: false }).order("id", { ascending: false }).range(from, from + PAGE - 1);
    if (error) { console.error("channel_orders:", error.message); break; }
    out.push(...((data as unknown as Row[]) ?? []));
    if (!data || data.length < PAGE) break;
  }
  return out;
}

export async function unifiedOrders(): Promise<UOrder[]> {
  const [own, ext] = await Promise.all([listOrders(), channelRows()]);
  // 자사몰 주문 상품명 (목업 데이터에는 이미 포함)
  if (adminEnabled() && own.length) {
    const { data: its } = await createServiceClient().from("order_items").select("order_id,product_name,qty").in("order_id", own.map((o) => o.id));
    const by: Record<number, { product_name: string; qty: number }[]> = {};
    for (const i of (its ?? []) as { order_id: number; product_name: string; qty: number }[]) (by[i.order_id] ??= []).push(i);
    for (const o of own) o.items = (by[o.id] ?? []) as typeof o.items;
  }
  const a: UOrder[] = own.map((o) => ({
    key: `bw-${o.id}`, channel: "beautywell", orderNo: o.order_no, place: "자사몰", buyer: o.customer_name ?? null, receiver: o.receiver_name, receiverPhone: o.receiver_phone, address: o.address, addressOnly: o.address, message: o.memo ?? null,
    total: o.total, status: o.status, statusText: null, orderedAt: o.created_at, items: (o.items ?? []).map((i) => ({ name: i.product_name, qty: i.qty })), invoiceRequested: o.invoice_requested,
  }));
  const b: UOrder[] = ext.map((r) => ({
    key: `${r.channel}-${r.id}`, channel: r.channel, orderNo: r.external_order_id, place: r.order_place, buyer: r.buyer_name, receiver: r.receiver_name, receiverPhone: r.receiver_phone, address: [r.zipcode ? `(${r.zipcode})` : "", r.address ?? ""].join(" ").trim() || null,
    zipcode: r.zipcode ?? null, addressOnly: r.address ?? null, message: r.shipping_message ?? null,
    total: Number(r.total_amount ?? 0), status: r.status, statusText: r.items?.find((i) => i.status_text)?.status_text ?? r.status_code, orderedAt: r.ordered_at ?? "",
    items: (r.items ?? []).map((i) => ({ name: i.name, option: i.option, qty: i.qty })),
    tracking: (r.items ?? []).filter((i) => i.tracking_no).map((i) => ({ carrier: i.carrier ?? null, no: i.tracking_no ?? null })),
    noTime: /excel/.test(r.src ?? "") || r.channel === "sabangnet" || r.channel === "vuka", orderDay: r.channel === "vuka" ? r.order_day ?? null : null,
  }));
  return [...a, ...b].sort((x, y) => (y.orderedAt || "").localeCompare(x.orderedAt || ""));
}
