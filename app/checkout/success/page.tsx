"use client";
import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { useStore } from "@/components/Store";

function SuccessInner() {
  const sp = useSearchParams();
  const { clearCart } = useStore();
  const [state, setState] = useState<"confirming" | "ok" | "fail">("confirming");
  const [msg, setMsg] = useState("");
  const [orderNo, setOrderNo] = useState("");
  const once = useRef(false);

  useEffect(() => {
    if (once.current) return;
    once.current = true;
    const paymentKey = sp.get("paymentKey");
    const orderId = sp.get("orderId");
    const amount = Number(sp.get("amount"));
    if (!paymentKey || !orderId || !amount) { setState("fail"); setMsg("결제 정보가 올바르지 않습니다."); return; }
    (async () => {
      try {
        const r = await fetch("/api/payments/confirm", {
          method: "POST", headers: { "content-type": "application/json" },
          body: JSON.stringify({ paymentKey, orderId, amount }),
        });
        const d = await r.json();
        if (r.ok) { setState("ok"); setOrderNo(d.orderNo || orderId); clearCart(); }
        else { setState("fail"); setMsg(d.error || "결제 승인에 실패했습니다."); }
      } catch {
        setState("fail"); setMsg("결제 승인 중 오류가 발생했습니다.");
      }
    })();
  }, [sp, clearCart]);

  if (state === "confirming") return (
    <div className="max-w-md mx-auto px-4 py-20 text-center">
      <div className="text-5xl animate-pulse">⏳</div>
      <h1 className="text-xl font-bold mt-4">결제를 확인하고 있어요…</h1>
      <p className="text-sm text-neutral-500 mt-2">잠시만 기다려 주세요.</p>
    </div>
  );

  if (state === "ok") return (
    <div className="max-w-md mx-auto px-4 py-20 text-center">
      <div className="text-5xl">✅</div>
      <h1 className="text-xl font-bold mt-4">결제가 완료되었습니다</h1>
      <p className="text-sm text-neutral-500 mt-2">주문번호 <b>{orderNo}</b></p>
      <div className="mt-6 flex gap-2 justify-center">
        <Link href="/mypage/orders" className="rounded-full bg-brand-600 text-white px-6 py-2.5 text-sm">주문내역</Link>
        <Link href="/" className="rounded-full border border-neutral-300 px-6 py-2.5 text-sm">홈으로</Link>
      </div>
    </div>
  );

  return (
    <div className="max-w-md mx-auto px-4 py-20 text-center">
      <div className="text-5xl">⚠️</div>
      <h1 className="text-xl font-bold mt-4">결제 승인에 실패했습니다</h1>
      <p className="text-sm text-accent mt-2">{msg}</p>
      <p className="text-xs text-neutral-400 mt-1">결제가 진행되다면 자동으로 취소되며, 중복 청구되지 않습니다.</p>
      <div className="mt-6 flex gap-2 justify-center">
        <Link href="/checkout" className="rounded-full bg-brand-600 text-white px-6 py-2.5 text-sm">다시 시도</Link>
        <Link href="/cart" className="rounded-full border border-neutral-300 px-6 py-2.5 text-sm">장바구니</Link>
      </div>
    </div>
  );
}

export default function CheckoutSuccess() {
  return <Suspense fallback={<div className="py-20 text-center text-sm text-neutral-400">불러오는 중…</div>}><SuccessInner /></Suspense>;
}
