import { NextResponse } from "next/server";
import { askShopMini } from "@/lib/shop/mini";
import { allow, clientIp } from "@/lib/shop/limit";

export const maxDuration = 30;

// POST /api/shop-mini — 쇼핑몰 AI 비서 「미니」. 누구나 쓸 수 있고 IP별로 횟수를 제한한다.
export async function POST(req: Request) {
  const ip = clientIp(req);
  if (!allow(`mini:${ip}`, 12, 60_000)) return NextResponse.json({ error: "조금만 쉬었다가 다시 물어봐 주세요." }, { status: 429 });
  const b = await req.json().catch(() => ({}));
  const r = await askShopMini(Array.isArray(b.messages) ? b.messages : []);
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status });
  return NextResponse.json({ text: r.text, cards: r.cards, actions: r.actions });
}
