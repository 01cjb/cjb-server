import { NextResponse } from "next/server";
import { isTestUser, requireWork } from "@/lib/work/auth";
import { setVipStatus } from "@/lib/work/vip";

// PATCH /api/work/vip/[id] { status: approved|rejected, memo } — VIP 인증 승인·반려
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { me, deny } = await requireWork({ menu: "salon-cert" });
  if (deny) return deny;
  if (isTestUser(me!)) return NextResponse.json({ error: "테스트 계정에서는 승인·반려를 할 수 없습니다." }, { status: 403 });
  const b = await req.json().catch(() => ({}));
  if (!["approved", "rejected"].includes(b.status)) return NextResponse.json({ error: "status 오류" }, { status: 400 });
  if (b.status === "rejected" && !String(b.memo ?? "").trim()) return NextResponse.json({ error: "반려 사유를 입력하세요." }, { status: 400 });
  const r = await setVipStatus(Number((await params).id), b.status, { memo: b.memo, handledBy: me!.name });
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: 400 });
  return NextResponse.json({ ok: true });
}
