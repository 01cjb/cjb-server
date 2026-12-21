"use client";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";

function FailInner() {
  const sp = useSearchParams();
  const code = sp.get("code");
  const message = sp.get("message");
  return (
    <div className="max-w-md mx-auto px-4 py-20 text-center">
      <div className="text-5xl">⚠️</div>
      <h1 className="text-xl font-bold mt-4">결제가 완료되지 않았습니다</h1>
      <p className="text-sm text-accent mt-2">{message || "결제가 취소되었거나 실패했습니다."}</p>
      {code && <p className="text-xs text-neutral-400 mt-1">오류코드: {code}</p>}
      <p className="text-xs text-neutral-400 mt-1">실제 청구는 이루어지지 않았습니다.</p>
      <div className="mt-6 flex gap-2 justify-center">
        <Link href="/checkout" className="rounded-full bg-brand-600 text-white px-6 py-2.5 text-sm">다시 시도</Link>
        <Link href="/cart" className="rounded-full border border-neutral-300 px-6 py-2.5 text-sm">장바구니</Link>
      </div>
    </div>
  );
}

export default function CheckoutFail() {
  return <Suspense fallback={<div className="py-20 text-center text-sm text-neutral-400">불러오는 중…</div>}><FailInner /></Suspense>;
}
