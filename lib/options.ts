// 상품 옵션 (예: 사이즈) — products.options = { name: "사이즈", values: ["6.5인치", "7인치"] }
// 옵션별 가격 차이는 없음. 주문 시 order_items.product_name 뒤에 [사이즈: 7인치] 로 붙여 저장.
export type ProductOptions = { name: string; values: string[] };

export function optionValues(p: { options?: ProductOptions | null } | null | undefined): string[] {
  const v = p?.options?.values;
  return Array.isArray(v) ? v.filter((x) => typeof x === "string" && x.trim()) : [];
}

export function optionName(p: { options?: ProductOptions | null } | null | undefined) {
  return (p?.options?.name ?? "").trim() || "옵션";
}

// 관리자 입력값 → 저장 형태. 값이 하나도 없으면 null(옵션 없음)
export function parseOptions(input: unknown): { value: ProductOptions | null; error?: string } {
  if (input == null || input === "") return { value: null };
  const o = input as { name?: unknown; values?: unknown };
  const raw = Array.isArray(o.values) ? o.values.map(String) : String(o.values ?? "").split(/[\n,]/);
  const values = [...new Set(raw.map((s) => s.trim()).filter(Boolean))];
  if (!values.length) return { value: null };
  if (values.length > 50) return { value: null, error: "옵션 값은 50개까지 넣을 수 있습니다" };
  if (values.some((s) => s.length > 40)) return { value: null, error: "옵션 값은 40자 이하로 넣어 주세요" };
  const name = String(o.name ?? "").trim().slice(0, 20) || "사이즈";
  return { value: { name, values } };
}

export const withOption = (name: string, optName: string, opt: string | null | undefined) => (opt ? `${name} [${optName}: ${opt}]` : name);

// 받침에 따라 을/를 (예: 사이즈를, 색상을)
export const eul = (w: string) => { const c = w.charCodeAt(w.length - 1); return c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 ? `${w}을` : `${w}를`; };
