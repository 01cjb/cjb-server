import "server-only";
import { getBrands, getCategories, getProducts } from "@/lib/data";
import type { Product } from "@/lib/types";

// 쇼핑몰 AI 비서 「미니」(보라 고양이 캐릭터) — 소비자가 음성·글로 상품을 찾고 장바구니에 담도록 돕는다.
// 개인정보는 다루지 않는다. VIP 인증 요청 양식은 화면(ShopMini)에서 처리하고, 미니는 안내만 한다.

const API = "https://api.anthropic.com/v1";
const HEAD = (key: string) => ({ "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" });

// 가벼운 모델 우선(haiku) — 공개 비서라 비용을 아낀다
let cachedModel: { id: string; at: number } | null = null;
async function pickModel(key: string): Promise<string> {
  if (process.env.SHOP_MINI_MODEL) return process.env.SHOP_MINI_MODEL;
  if (cachedModel && Date.now() - cachedModel.at < 6 * 3600e3) return cachedModel.id;
  const r = await fetch(`${API}/models?limit=100`, { headers: HEAD(key), cache: "no-store" });
  if (!r.ok) throw new Error(`모델 목록을 가져오지 못했습니다 (${r.status})`);
  const ids: string[] = ((await r.json()).data ?? []).map((m: { id: string }) => m.id);
  const id = ids.find((i) => /haiku/i.test(i)) ?? ids.find((i) => /sonnet/i.test(i)) ?? ids[0];
  if (!id) throw new Error("사용할 수 있는 모델이 없습니다.");
  cachedModel = { id, at: Date.now() };
  return id;
}

export type MiniCard = { id: number; name: string; price: number; salon_price: number | null; hasVip: boolean; priceHidden: boolean; thumbnail_url: string | null; soldout: boolean };
export type MiniMsg = { role: "user" | "assistant"; content: string };

const toCard = (p: Product): MiniCard => ({
  id: p.id, name: p.name,
  price: p.price, salon_price: p.salon_price ?? null, hasVip: !!p.has_vip_price || p.salon_price != null,
  priceHidden: !!p.price_hidden, thumbnail_url: p.thumbnail_url ?? null, soldout: p.status === "soldout",
});

// 모델에게 줄 한 줄 요약(개인정보 없음). 가격이 비공개면 숨긴 채로 알려 줌
function line(p: Product): string {
  const price = p.price_hidden ? "가격 로그인 후 공개" : `${p.price.toLocaleString("ko-KR")}원`;
  const vip = p.salon_price != null ? ` (VIP가 ${p.salon_price.toLocaleString("ko-KR")}원)` : p.has_vip_price ? " (VIP가 있음·로그인 후 공개)" : "";
  return `#${p.id} ${p.name} — ${price}${vip}${p.status === "soldout" ? " [품절]" : ""}`;
}

async function catalogHint(): Promise<string> {
  const [cats, brands] = await Promise.all([getCategories(), getBrands()]);
  return `카테고리: ${cats.map((c) => c.name).join(", ")}\n브랜드: ${brands.map((b) => b.name).slice(0, 40).join(", ")}`;
}

const SYSTEM = (hint: string) => `당신은 이·미용 복지몰 「뷰티웰」의 쇼핑 도우미 「미니」입니다. 보라색 고양이 캐릭터예요.
- 손님에게 한국어 존댓말로 짧고 친근하게 답합니다. 음성으로도 읽히니 표·기호·마크다운을 쓰지 말고 문장으로 말합니다. 보통 1~3문장.
- 손님이 찾는 상품은 반드시 search_products 도구로 먼저 찾습니다. 도구가 돌려준 실제 상품만 추천하고, 없는 상품·가격은 지어내지 않습니다. 못 찾으면 비슷한 말로 다시 찾아보거나 솔직히 없다고 합니다.
- "이거 담아줘", "3개 넣어줘"처럼 장바구니에 담아 달라고 하면 add_to_cart 도구를 씁니다. 어떤 상품인지 분명하지 않으면 먼저 물어봅니다.
- 추천할 때는 상품 이름과 가격을 자연스럽게 말합니다. 상품 카드는 화면에 따로 보여지니, 번호(#)나 링크를 문장에 넣지는 않습니다.
- 가격이 "로그인 후 공개"인 손님에게는 로그인하면 회원가·VIP가를 볼 수 있다고 한 번만 안내합니다.
- 미용사·원장님이면 'VIP 인증'을 받으면 더 싼 VIP가로 살 수 있다고 안내할 수 있습니다. 신청은 채팅창 위의 'VIP 인증 요청' 버튼으로 하면 된다고 알려 줍니다. 미니가 직접 승인하지는 못합니다.
- 결제·주소·주문 변경 같은 건 손님이 직접 장바구니와 결제 화면에서 하도록 안내합니다.

[우리 가게 분류]
${hint}`;

const TOOLS = [
  { name: "search_products", description: "뷰티웰에서 파는 상품을 찾는다. 손님 말에서 핵심어(예: 틴닝가위, 매직기, 돈모 브러쉬)를 query로 넣는다.", input_schema: { type: "object", properties: { query: { type: "string", description: "검색어(상품 핵심어). 한 번에 하나" }, sort: { type: "string", enum: ["new", "price_asc", "price_desc"], description: "정렬: 최신 new, 싼 순 price_asc, 비싼 순 price_desc" } }, required: ["query"] } },
  { name: "add_to_cart", description: "search_products로 찾은 상품을 장바구니에 담는다. id는 그 결과의 #번호.", input_schema: { type: "object", properties: { id: { type: "number", description: "상품 번호(#뒤 숫자)" }, qty: { type: "number", description: "수량(기본 1)" } }, required: ["id"] } },
];

const MAX_TOKENS = 1500;

export async function askShopMini(history: MiniMsg[]): Promise<{ ok: true; text: string; cards: MiniCard[]; actions: { id: number; qty: number }[] } | { ok: false; error: string; status: number }> {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return { ok: false, error: "미니가 아직 연결되지 않았습니다.", status: 503 };
  const msgs = history.filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim())
    .slice(-10).map((m) => ({ role: m.role, content: m.content.slice(0, 1000) }));
  while (msgs.length && msgs[0].role !== "user") msgs.shift();
  if (!msgs.length || msgs[msgs.length - 1].role !== "user") return { ok: false, error: "무엇을 찾아 드릴까요?", status: 400 };

  const cardsById = new Map<number, MiniCard>();
  const actions: { id: number; qty: number }[] = [];

  async function runTool(name: string, input: Record<string, unknown>): Promise<string> {
    if (name === "search_products") {
      const query = String(input.query ?? "").trim().slice(0, 40);
      const sort = ["new", "price_asc", "price_desc"].includes(String(input.sort)) ? (input.sort as "new" | "price_asc" | "price_desc") : undefined;
      if (!query) return "검색어가 비었습니다.";
      const list = await getProducts({ q: query, sort, limit: 8 });
      if (!list.length) return `'${query}'에 맞는 상품을 찾지 못했습니다.`;
      for (const p of list) cardsById.set(p.id, toCard(p));
      return `찾은 상품 ${list.length}개:\n${list.map(line).join("\n")}`;
    }
    if (name === "add_to_cart") {
      const id = Number(input.id); const qty = Math.max(1, Math.min(99, Number(input.qty) || 1));
      if (!id) return "어떤 상품인지 번호가 필요합니다.";
      let card = cardsById.get(id);
      if (!card) { const p = await getProductsByIdSafe(id); if (p) { card = toCard(p); cardsById.set(id, card); } }
      if (!card) return "그 상품을 찾지 못했습니다. 먼저 상품을 검색해 주세요.";
      if (card.soldout) return `${card.name}은(는) 품절이라 담을 수 없습니다.`;
      actions.push({ id, qty });
      return `${card.name} ${qty}개를 장바구니에 담았습니다.`;
    }
    return "알 수 없는 요청입니다.";
  }

  try {
    const [model, hint] = await Promise.all([pickModel(key), catalogHint()]);
    const system = SYSTEM(hint);
    type Block = { type: string; text?: string; id?: string; name?: string; input?: Record<string, unknown> };
    const convo: { role: string; content: unknown }[] = [...msgs];
    let j: { content?: Block[]; stop_reason?: string; error?: { type?: string; message?: string } } = {};
    for (let step = 0; step < 4; step++) {
      const r = await fetch(`${API}/messages`, { method: "POST", headers: HEAD(key), body: JSON.stringify({ model, max_tokens: MAX_TOKENS, system, messages: convo, tools: TOOLS }) });
      j = await r.json().catch(() => ({}));
      if (!r.ok) {
        const t = j?.error?.type as string | undefined;
        if (r.status === 429) return { ok: false, error: "지금 손님이 많아요. 잠시 뒤 다시 물어봐 주세요.", status: 429 };
        if (t === "billing_error" || /credit|balance/i.test(j?.error?.message ?? "")) return { ok: false, error: "지금은 미니가 쉬고 있어요. 조금 뒤 다시 와 주세요.", status: 402 };
        return { ok: false, error: "미니가 답하지 못했어요. 잠시 뒤 다시 시도해 주세요.", status: 502 };
      }
      const uses = (j.content ?? []).filter((c) => c.type === "tool_use");
      if (j.stop_reason !== "tool_use" || !uses.length) break;
      const results = [];
      for (const u of uses) results.push({ type: "tool_result", tool_use_id: u.id, content: await runTool(u.name ?? "", u.input ?? {}) });
      convo.push({ role: "assistant", content: j.content }, { role: "user", content: results });
    }
    const body = (j.content ?? []).filter((c) => c.type === "text").map((c) => c.text ?? "").join("").trim();
    // 담은 상품·추천 상품을 카드로 보냄(담은 것 먼저). 최대 8개
    const addedIds = actions.map((a) => a.id);
    const ordered = [...addedIds, ...[...cardsById.keys()].filter((id) => !addedIds.includes(id))];
    const cards = ordered.map((id) => cardsById.get(id)!).filter(Boolean).slice(0, 8);
    return { ok: true, text: body || "무엇을 찾아 드릴까요?", cards, actions };
  } catch (e) {
    return { ok: false, error: (e as Error).message || "미니 연결에 실패했어요.", status: 502 };
  }
}

// add_to_cart에서 검색 없이 id만 왔을 때 대비 (보통은 검색 결과에 있음)
async function getProductsByIdSafe(id: number): Promise<Product | null> {
  const { getProductsByIds } = await import("@/lib/data");
  const [p] = await getProductsByIds([id]);
  return p ?? null;
}
