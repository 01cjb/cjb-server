import "server-only";
import { createServiceClient } from "@/lib/auth";
import { workLive } from "./auth";

// 상품 DB (SKU 목록) — 쇼핑몰 상품(products)과 별개인 사내 조회용 표 (sku_items)
export type Sku = { id: number; product_no: string; name: string; ecount_code: string | null; ecount_name: string | null; sale_status: "on" | "off" | "soldout"; price: number; discount_price: number };
export const SKU_STATUS: Record<string, string> = { on: "판매중", off: "판매중지", soldout: "품절" };
export const SKU_PAGE = 100;

const COLS = "id,product_no,name,ecount_code,ecount_name,sale_status,price,discount_price";
const db = () => createServiceClient();
// 검색어에서 조회 문법에 쓰이는 글자는 뺌
const clean = (q?: string) => (q ?? "").replace(/[,()%*\\"']/g, " ").trim().slice(0, 60);

export async function listSku(o: { q?: string; status?: string; page?: number }): Promise<{ list: Sku[]; total: number; counts: Record<string, number>; q: string; page: number }> {
  const q = clean(o.q);
  const page = Math.max(1, Math.floor(o.page ?? 1) || 1);
  const empty = { list: [], total: 0, counts: { all: 0, on: 0, off: 0, soldout: 0 }, q, page };
  if (!workLive()) return empty;
  const filter = <T extends { or: (f: string) => T }>(b: T) => (q ? b.or(`name.ilike.%${q}%,ecount_name.ilike.%${q}%,product_no.ilike.%${q}%,ecount_code.ilike.%${q}%`) : b);
  const count = async (s?: string) => {
    let b = filter(db().from("sku_items").select("id", { count: "exact", head: true }));
    if (s) b = b.eq("sale_status", s);
    return (await b).count ?? 0;
  };
  let b = filter(db().from("sku_items").select(COLS, { count: "exact" }));
  if (o.status && SKU_STATUS[o.status]) b = b.eq("sale_status", o.status);
  const from = (page - 1) * SKU_PAGE;
  const [main, all, on, off, soldout] = await Promise.all([b.order("name").order("id").range(from, from + SKU_PAGE - 1), count(), count("on"), count("off"), count("soldout")]);
  if (main.error) return empty;
  return { list: (main.data ?? []) as Sku[], total: main.count ?? 0, counts: { all, on, off, soldout }, q, page };
}
