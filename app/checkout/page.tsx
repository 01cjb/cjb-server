"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { loadTossPayments, ANONYMOUS, type TossPaymentsWidgets } from "@tosspayments/tosspayments-sdk";
import { useStore } from "@/components/Store";
import { useQuote, won } from "@/components/useQuote";

const TOSS_CLIENT_KEY = process.env.NEXT_PUBLIC_TOSS_CLIENT_KEY || "";
const hasToss = !!TOSS_CLIENT_KEY;

export default function Checkout() {
  const { cart, grade, clearCart } = useStore();
  const q = useQuote();
  const total = q?.total ?? 0;
  const [form, setForm] = useState({ name: "", phone: "", address: "", memo: "" });
  const [invoice, setInvoice] = useState(false);
  const [result, setResult] = useState<{ orderNo?: string; error?: string; mock?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [widgetReady, setWidgetReady] = useState(false);
  const widgetsRef = useRef<TossPaymentsWidgets | null>(null);
  const initedRef = useRef(false);

  const orderName = q && q.items.length
    ? `${q.items[0].name}${q.items.length > 1 ? ` 외 ${q.items.length - 1}건` : ""}`
    : "뷰티웰 주문";

  // 결제위젯 초기화 (최초 1회, 금액이 정해진 뒤)
  useEffect(() => {
    if (!hasToss || initedRef.current || total <= 0) return;
    initedRef.current = true;
    let cancelled = false;
    (async () => {
      try {
        const toss = await loadTossPayments(TOSS_CLIENT_KEY);
        const widgets = toss.widgets({ customerKey: ANONYMOUS });
        await widgets.setAmount({ value: total, currency: "KRW" });
        await Promise.all([
          widgets.renderPaymentMethods({ selector: "#payment-method", variantKey: "DEFAULT" }),
          widgets.renderAgreement({ selector: "#agreement", variantKey: "AGREEMENT" }),
        ]);
        if (cancelled) return;
        widgetsRef.current = widgets;
        setWidgetReady(true);
      } catch {
        initedRef.current = false;
      }
    })();
    return () => { cancelled = true; };
  }, [total]);

  // 금액이 바뀌면 위젯에 반영
  useEffect(() => {
    if (widgetsRef.current && total > 0) widgetsRef.current.setAmount({ value: total, currency: "KRW" });
  }, [total]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setResult(null);
    if (!form.name || !form.phone || !form.address) { setResult({ error: "배송 정보를 입력해 주세요." }); return; }
    setBusy(true);
    // 1) 주문을 pending 상태로 먼저 생성 → 주문번호 확보
    const r = await fetch("/api/orders", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ lines: cart, grade, receiver: form, invoice }),
    });
    const d = await r.json();
    if (!r.ok) { setBusy(false); setResult(d); return; }
    const orderNo: string = d.orderNo;

    // 2) 토스 키가 없으면 기존 방식(결제 없이 접수)으로 폴백
    if (!widgetsRef.current) {
      clearCart();
      setBusy(false);
      setResult({ orderNo, mock: d.mock });
      return;
    }

    // 3) 결제 요청 (성공 시 successUrl로 리다이렉트)
    try {
      await widgetsRef.current.requestPayment({
        orderId: orderNo,
        orderName,
        successUrl: `${window.location.origin}/checkout/success`,
        failUrl: `${window.location.origin}/checkout/fail`,
        customerName: form.name,
        customerMobilePhone: form.phone.replace(/[^0-9]/g, ""),
      });
    } catch {
      setBusy(false);
      setResult({ error: "결제가 취소되었거나 오류가 발생했습니다. 다시 시도해 주세요." });
    }
  };

  if (result?.orderNo) return (
    <div className="max-w-md mx-auto px-4 py-20 text-center">
      <div className="text-5xl">✅</div>
      <h1 className="text-xl font-bold mt-4">주문이 접수되었습니다</h1>
      <p className="text-sm text-neutral-500 mt-2">주문번호 <b>{result.orderNo}</b>{result.mock && " (목업 — DB 미저장)"}</p>
      <p className="text-xs text-neutral-400 mt-1">결제 수단 연동(토스) 전이라 결제 없이 접수되었습니다.</p>
      <Link href="/" className="inline-block mt-6 rounded-full bg-brand-600 text-white px-6 py-2.5 text-sm">홈으로</Link>
    </div>
  );

  const field = (k: keyof typeof form, label: string, ph: string) => (
    <label className="block text-sm"><span className="text-neutral-600">{label}</span>
      <input required={k !== "memo"} value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} placeholder={ph} className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2.5 outline-none focus:border-brand-500" />
    </label>
  );

  return (
    <form onSubmit={submit} className="max-w-4xl mx-auto px-4 py-6 grid gap-6 @3xl:grid-cols-[1fr_280px]">
      <div className="space-y-4">
        <h1 className="text-2xl font-bold">주문/결제</h1>
        {field("name", "받는 분", "홍길동")}
        {field("phone", "연락처", "010-0000-0000")}
        {field("address", "주소", "서울시 관악구 ...")}
        {field("memo", "배송 메모 (선택)", "부재 시 문 앞")}
        <label className="flex items-start gap-2 rounded-xl bg-brand-50 p-4 text-sm"><input type="checkbox" checked={invoice} onChange={(e) => setInvoice(e.target.checked)} className="mt-0.5 accent-brand-600" /><span><b>세금계산서 발행 요청</b><br /><span className="text-xs text-neutral-500">결제완료 시 마이페이지 사업자정보로 자동 발행됩니다.</span></span></label>

        {hasToss ? (
          <div className="space-y-3">
            <h2 className="text-sm font-semibold text-neutral-700">결제수단</h2>
            <div id="payment-method" />
            <div id="agreement" />
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-neutral-300 p-4 text-sm text-neutral-500">
            결제수단 영역 — 토스 클라이언트 키(NEXT_PUBLIC_TOSS_CLIENT_KEY) 설정 시 결제위젯이 표시됩니다.
          </div>
        )}
      </div>
      <aside className="rounded-2xl bg-neutral-50 p-5 h-fit space-y-2 text-sm">
        <p className="font-semibold mb-2">주문상품 {q?.items.length ?? 0}건</p>
        {q?.items.some((i) => i.optName) && (
          <ul className="space-y-1 pb-2 text-xs text-neutral-600">
            {q.items.filter((i) => i.optName).map((i) => (
              <li key={`${i.id}|${i.rawOpt ?? ""}`} className={i.needOpt ? "text-accent" : ""}>{i.name} · {i.optName}: {i.opt ?? "선택 안 함"} × {i.qty}</li>
            ))}
          </ul>
        )}
        {q?.items.some((i) => i.needOpt) && <p className="text-xs text-accent">장바구니에서 옵션을 골라야 주문할 수 있어요.</p>}
        <div className="flex justify-between"><span>상품금액</span><span>{q ? won(q.subtotal) : "-"}</span></div>
        <div className="flex justify-between"><span>배송비</span><span>{q ? won(q.shipping) : "-"}</span></div>
        <div className="flex justify-between text-lg font-bold pt-3 border-t border-neutral-200"><span>총 결제금액</span><span className="text-brand-700">{q ? won(q.total) : "-"}</span></div>
        {result?.error && <p className="text-accent text-xs">{result.error}</p>}
        <button disabled={busy || !cart.length || !!q?.items.some((i) => i.needOpt) || (hasToss && !widgetReady)} className="w-full rounded-xl bg-brand-600 text-white font-semibold py-3 mt-3 disabled:opacity-40">
          {busy ? "처리 중…" : hasToss ? `${q ? won(q.total) : ""} 결제하기` : "주문하기"}
        </button>
        {hasToss && !widgetReady && <p className="text-xs text-neutral-400 text-center">결제 모듈 불러오는 중…</p>}
      </aside>
    </form>
  );
}
