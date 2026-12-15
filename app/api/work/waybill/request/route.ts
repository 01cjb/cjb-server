import { NextResponse } from "next/server";
import { requireWork } from "@/lib/work/auth";
import { createWaybillReq, listWaybillReqs } from "@/lib/work/waybill-request";

// 송장 등록 요청 목록 / 접수 (송장 메뉴 권한)
export async function GET() {
  const { deny } = await requireWork({ menu: "waybill" });
  if (deny) return deny;
  return NextResponse.json({ items: await listWaybillReqs() }, { headers: { "cache-control": "no-store" } });
}

export async function POST(req: Request) {
  const { me, deny } = await requireWork({ menu: "waybill" });
  if (deny || !me) return deny!;
  const b = await req.json().catch(() => ({}));
  const r = await createWaybillReq(me, { date: String(b.date ?? ""), slips: String(b.slips ?? ""), firms: Array.isArray(b.firms) ? b.firms.map(String) : [] });
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: 400 });
  return NextResponse.json({ ok: true, id: r.id, count: r.count });
}
