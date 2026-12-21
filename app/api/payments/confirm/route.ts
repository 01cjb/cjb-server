import { NextResponse } from "next/server";
import { adminEnabled, createServiceClient } from "@/lib/auth";
import { confirmTossPayment, tossEnabled } from "@/lib/toss";

// POST /api/payments/confirm — 토스 결제 성공 리다이렉트 후 서버 승인
// body: { paymentKey, orderId, amount }  (orderId = 주문번호 order_no)
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const paymentKey = String(body?.paymentKey ?? "");
  const orderId = String(body?.orderId ?? "");
  const amount = Math.round(Number(body?.amount) || 0);
  if (!paymentKey || !orderId || !amount) {
    return NextResponse.json({ error: "결제 정보가 올바르지 않습니다." }, { status: 400 });
  }

  // DB 미연결(목업) 환경: 주문 대조 불가 → 토스 키가 있으면 승인만 수행, 없으면 목업 성공
  if (!adminEnabled()) {
    if (!tossEnabled()) return NextResponse.json({ orderNo: orderId, mock: true, status: "paid" });
    const r = await confirmTossPayment({ paymentKey, orderId, amount });
    if (!r.ok) return NextResponse.json({ error: (r.data as any)?.message ?? "결제 승인 실패", code: (r.data as any)?.code }, { status: 400 });
    return NextResponse.json({ orderNo: orderId, status: "paid", method: (r.data as any)?.method });
  }

  const db = createServiceClient();
  const { data: order, error } = await db
    .from("orders")
    .select("id, total, status")
    .eq("order_no", orderId)
    .single();
  if (error || !order) return NextResponse.json({ error: "주문을 찾을 수 없습니다." }, { status: 404 });

  // 금액 위변조 방지: 서버에 저장된 주문 금액과 반드시 일치해야 승인
  if (Number(order.total) !== amount) {
    return NextResponse.json({ error: "결제 금액이 주문 금액과 일치하지 않습니다." }, { status: 400 });
  }
  // 이미 결제된 주문은 중복 승인하지 않음(멱등)
  if (order.status === "paid" || order.status === "preparing" || order.status === "shipped" || order.status === "delivered") {
    return NextResponse.json({ orderNo: orderId, status: order.status, already: true });
  }

  if (!tossEnabled()) {
    return NextResponse.json({ error: "서버에 토스 시크릿 키(TOSS_SECRET_KEY)가 설정되지 않았습니다." }, { status: 500 });
  }

  const r = await confirmTossPayment({ paymentKey, orderId, amount });
  if (!r.ok) {
    return NextResponse.json({ error: (r.data as any)?.message ?? "결제 승인 실패", code: (r.data as any)?.code }, { status: 400 });
  }

  const method = (r.data as any)?.method ?? null;
  const { error: upErr } = await db
    .from("orders")
    .update({
      status: "paid",
      paid_at: new Date().toISOString(),
      payment_provider: "toss",
      payment_key: paymentKey,
      payment_method: method,
      payment_raw: r.data,
    })
    .eq("id", order.id);
  if (upErr) return NextResponse.json({ error: upErr.message }, { status: 500 });

  // 상태 변경 로그(있으면 best-effort)
  await db.from("order_status_logs").insert({ order_id: order.id, from_status: order.status, to_status: "paid" }).then(() => {}, () => {});

  return NextResponse.json({ orderNo: orderId, status: "paid", method });
}
