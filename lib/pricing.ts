import type { Product } from "./types";
import { optionName, optionValues } from "./options";
export type Grade = "general" | "salon" | "vip";
export const FREE_SHIPPING = 60000; // 이 금액 이상이면 무료배송 (화면 안내·운영규칙 문서도 이 값을 씀)
export const SHIPPING_FEE = 3000;
const w = (n: number) => n.toLocaleString("ko-KR") + "원";
export const SHIPPING_TEXT = `${w(FREE_SHIPPING)} 이상 무료배송`;
export const SHIPPING_FEE_TEXT = w(SHIPPING_FEE);

export const unitPrice = (p: Product, grade: Grade) => (grade !== "general" && p.salon_price ? p.salon_price : p.price);

export type QuoteLine = { id: number; qty: number; opt?: string | null };

export function quote(products: Product[], lines: QuoteLine[], grade: Grade) {
  const items = lines
    .map((l) => {
      const p = products.find((x) => x.id === l.id);
      if (!p) return null;
      const unit = unitPrice(p, grade);
      const blocked = p.vip_only && grade === "general";
      // 옵션 상품: 고른 값이 목록에 있어야 주문 가능
      const opts = optionValues(p);
      const opt = opts.length && l.opt && opts.includes(l.opt) ? l.opt : null;
      const needOpt = opts.length > 0 && !opt;
      return {
        id: p.id, name: p.name, unit, qty: l.qty, amount: unit * l.qty, blocked, thumbnail_url: p.thumbnail_url ?? null, brand_id: p.brand_id, category_id: p.category_id,
        opt, needOpt, optName: opts.length ? optionName(p) : null, optValues: opts, rawOpt: l.opt ?? null,
      };
    })
    .filter((x): x is NonNullable<typeof x> => !!x);
  const subtotal = items.filter((i) => !i.blocked && !i.needOpt).reduce((a, i) => a + i.amount, 0);
  const shipping = subtotal === 0 || subtotal >= FREE_SHIPPING ? 0 : SHIPPING_FEE;
  return { items, subtotal, shipping, total: subtotal + shipping };
}
