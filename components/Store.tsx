"use client";
import { createContext, useContext, useEffect, useState } from "react";

// 장바구니·찜 상태 (비로그인: localStorage / 로그인 후 Supabase cart_items·wishlists 로 동기화 예정)
// opt: 옵션 상품이면 고른 값(예: "7인치"). 같은 상품이라도 옵션이 다르면 다른 줄
type CartLine = { id: number; qty: number; opt?: string | null };
const same = (l: CartLine, id: number, opt?: string | null) => l.id === id && (l.opt ?? null) === (opt ?? null);
type Ctx = {
  cart: CartLine[];
  wish: number[];
  grade: "general" | "salon" | "vip";
  addToCart: (id: number, qty?: number, opt?: string | null) => void;
  setQty: (id: number, qty: number, opt?: string | null) => void;
  setOpt: (id: number, from: string | null | undefined, to: string) => void;
  removeFromCart: (id: number, opt?: string | null) => void;
  clearCart: () => void;
  toggleWish: (id: number) => void;
  setGrade: (g: Ctx["grade"]) => void;
  serverGrade: Ctx["grade"] | null;
};
const StoreCtx = createContext<Ctx | null>(null);

const load = <T,>(k: string, d: T): T => {
  try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : d; } catch { return d; }
};
const save = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

export function StoreProvider({ children, serverGrade = null }: { children: React.ReactNode; serverGrade?: Ctx["grade"] | null }) {
  const [cart, setCart] = useState<CartLine[]>([]);
  const [wish, setWish] = useState<number[]>([]);
  const [grade, setGradeState] = useState<Ctx["grade"]>("general");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setCart(load("bw_cart", []));
    setWish(load("bw_wish", []));
    setGradeState(serverGrade ?? load("bw_grade", "general"));
    setReady(true);
  }, []);
  useEffect(() => { if (ready) save("bw_cart", cart); }, [cart, ready]);
  useEffect(() => { if (ready) save("bw_wish", wish); }, [wish, ready]);
  useEffect(() => { if (ready) save("bw_grade", grade); }, [grade, ready]);

  const value: Ctx = {
    cart, wish, grade,
    addToCart: (id, qty = 1, opt = null) =>
      setCart((c) => (c.some((l) => same(l, id, opt)) ? c.map((l) => (same(l, id, opt) ? { ...l, qty: l.qty + qty } : l)) : [...c, opt ? { id, qty, opt } : { id, qty }])),
    setQty: (id, qty, opt = null) => setCart((c) => c.map((l) => (same(l, id, opt) ? { ...l, qty: Math.max(1, qty) } : l))),
    // 장바구니에서 옵션 바꾸기: 같은 옵션 줄이 이미 있으면 수량을 합침
    setOpt: (id, from, to) => setCart((c) => {
      const cur = c.find((l) => same(l, id, from));
      if (!cur || (from ?? null) === to) return c;
      const rest = c.filter((l) => !same(l, id, from));
      return rest.some((l) => same(l, id, to)) ? rest.map((l) => (same(l, id, to) ? { ...l, qty: l.qty + cur.qty } : l)) : c.map((l) => (l === cur ? { id, qty: cur.qty, opt: to } : l));
    }),
    removeFromCart: (id, opt = null) => setCart((c) => c.filter((l) => !same(l, id, opt))),
    clearCart: () => setCart([]),
    toggleWish: (id) => setWish((w) => (w.includes(id) ? w.filter((x) => x !== id) : [...w, id])),
    setGrade: (g) => { if (!serverGrade) setGradeState(g); },
    serverGrade,
  };
  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>;
}

export const useStore = () => {
  const c = useContext(StoreCtx);
  if (!c) throw new Error("StoreProvider missing");
  return c;
};
