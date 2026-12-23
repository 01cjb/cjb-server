"use client";
import Link from "next/link";
import ProductThumb from "@/components/ProductThumb";
import { useStore } from "@/components/Store";
import { useQuote, won } from "@/components/useQuote";
import { SHIPPING_TEXT } from "@/lib/pricing";

export default function CartPage() {
  const { cart, setQty, setOpt, removeFromCart } = useStore();
  const q = useQuote();
  const needOpt = !!q?.items.some((i) => i.needOpt);
  return (
    <div className="max-w-4xl mx-auto px-4 py-6">
      <h1 className="text-2xl font-bold mb-6">장바구니</h1>
      {!cart.length ? (
        <div className="py-20 text-center text-neutral-400">
          장바구니가 비어 있습니다.<br />
          <Link href="/category/best" className="inline-block mt-4 rounded-full bg-brand-600 text-white px-5 py-2 text-sm">BEST 상품 보러가기</Link>
        </div>
      ) : (
        <div className="grid gap-6 @3xl:grid-cols-[1fr_280px]">
          <ul className="divide-y divide-neutral-200 border-y border-neutral-200">
            {q?.items.map((i) => (
              <li key={`${i.id}|${i.rawOpt ?? ""}`} className="flex gap-3 py-4">
                <Link href={`/product/${i.id}`} className="size-20 rounded-lg overflow-hidden shrink-0"><ProductThumb id={i.id} src={i.thumbnail_url} /></Link>
                <div className="flex-1 min-w-0">
                  <Link href={`/product/${i.id}`} className="text-sm line-clamp-2">{i.name}</Link>
                  {i.blocked && <p className="text-xs text-accent mt-1">VIP 전용 상품 — 결제에서 제외됩니다</p>}
                  {!!i.optValues?.length && (
                    <label className="mt-1.5 flex items-center gap-2 text-xs text-neutral-600">
                      {i.optName}
                      <select value={i.opt ?? ""} onChange={(e) => e.target.value && setOpt(i.id, i.rawOpt, e.target.value)}
                        className={`rounded-md border px-2 py-1 text-xs bg-white ${i.needOpt ? "border-accent text-accent" : "border-neutral-300"}`}>
                        <option value="">{i.optName} 선택</option>
                        {i.optValues.map((v) => <option key={v} value={v}>{v}</option>)}
                      </select>
                    </label>
                  )}
                  <div className="flex items-center justify-between mt-2">
                    <div className="flex items-center border border-neutral-300 rounded-lg text-sm">
                      <button className="px-2.5 py-1" onClick={() => setQty(i.id, i.qty - 1, i.rawOpt)}>−</button>
                      <span className="w-8 text-center">{i.qty}</span>
                      <button className="px-2.5 py-1" onClick={() => setQty(i.id, i.qty + 1, i.rawOpt)}>+</button>
                    </div>
                    <b className="text-sm">{q.hidden ? "회원공개" : won(i.amount)}</b>
                  </div>
                </div>
                <button onClick={() => removeFromCart(i.id, i.rawOpt)} className="text-neutral-400 text-sm self-start" aria-label="삭제">✕</button>
              </li>
            ))}
          </ul>
          <aside className="rounded-2xl bg-neutral-50 p-5 h-fit space-y-2 text-sm">
            {q?.hidden && <p className="rounded-lg bg-white p-3 text-[13px] text-neutral-600">가격은 <b>회원에게만 공개</b>돼요. 로그인하면 금액이 보여요.</p>}
            <div className="flex justify-between"><span>상품금액</span><span>{q && !q.hidden ? won(q.subtotal) : "-"}</span></div>
            <div className="flex justify-between"><span>배송비</span><span>{q && !q.hidden ? won(q.shipping) : "-"}</span></div>
            <p className="text-xs text-neutral-400">{SHIPPING_TEXT}</p>
            <div className="flex justify-between text-lg font-bold pt-3 border-t border-neutral-200"><span>결제예정금액</span><span className="text-brand-700">{q && !q.hidden ? won(q.total) : "-"}</span></div>
            {needOpt && !q?.hidden && <p className="text-xs text-accent">옵션(사이즈 등)을 고르지 않은 상품이 있어요. 위에서 골라 주세요.</p>}
            {needOpt && !q?.hidden
              ? <button disabled className="block w-full text-center rounded-xl bg-brand-600 text-white font-semibold py-3 mt-3 opacity-40">주문하기</button>
              : <Link href={q?.hidden ? "/login" : "/checkout"} className="block text-center rounded-xl bg-brand-600 text-white font-semibold py-3 mt-3">{q?.hidden ? "로그인하고 주문하기" : "주문하기"}</Link>}
          </aside>
        </div>
      )}
    </div>
  );
}
