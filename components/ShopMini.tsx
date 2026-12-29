"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useStore } from "./Store";
import { MINI_FACE } from "@/lib/shop/mini-face";

// 쇼핑몰 AI 비서 「미니」(보라 고양이) — 상품을 음성·글로 찾아 주고 장바구니에 담아 주며, VIP 인증 요청을 받는다.
// 음성: 브라우저 기본 기능(추가 비용 없음). 말하기는 크롬·엣지 위주, 읽어 주기는 대부분 브라우저.
type Card = { id: number; name: string; price: number; salon_price: number | null; hasVip: boolean; priceHidden: boolean; thumbnail_url: string | null; soldout: boolean };
type Msg = { role: "user" | "assistant"; content: string; bad?: boolean; cards?: Card[] };
type Rec = { lang: string; interimResults: boolean; continuous: boolean; start: () => void; stop: () => void; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null; onend: (() => void) | null; onerror: ((e: { error: string }) => void) | null };
const QUICK = ["틴닝가위 추천해줘", "제일 싼 매직기 뭐야?", "돈모 브러쉬 보여줘"];
const won = (n: number) => n.toLocaleString("ko-KR") + "원";

export default function ShopMini() {
  const { addToCart } = useStore();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"chat" | "vip">("chat");
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState("");
  const [speak, setSpeak] = useState(false);
  const [listening, setListening] = useState(false);
  const [canHear, setCanHear] = useState(false);
  const [canSpeak, setCanSpeak] = useState(false);
  const rec = useRef<Rec | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);

  // 하단 탭바의 '미니' 버튼이 이 이벤트를 쏘면 열림
  useEffect(() => {
    const onOpen = () => { setTab("chat"); setOpen(true); };
    window.addEventListener("bw:open-mini", onOpen);
    return () => window.removeEventListener("bw:open-mini", onOpen);
  }, []);

  useEffect(() => {
    const w = window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec };
    setCanHear(!!(w.SpeechRecognition || w.webkitSpeechRecognition));
    setCanSpeak("speechSynthesis" in window);
    try { setSpeak(localStorage.getItem("mini.speak") === "1"); } catch { /* 무시 */ }
    return () => { try { window.speechSynthesis?.cancel(); rec.current?.stop(); } catch { /* 무시 */ } };
  }, []);
  useEffect(() => { box.current?.scrollTo({ top: box.current.scrollHeight, behavior: "smooth" }); }, [msgs, busy]);
  useEffect(() => { if (open && tab === "chat") setTimeout(() => input.current?.focus(), 50); if (!open) { try { window.speechSynthesis?.cancel(); } catch { /* 무시 */ } } }, [open, tab]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(""), 1800); return () => clearTimeout(t); }, [toast]);

  function say(t: string) {
    if (!canSpeak) return;
    try {
      const s = window.speechSynthesis; s.cancel();
      const parts = t.replace(/[*#_`>]+/g, " ").split(/(?<=[.!?。]|다\.|요\.)\s+|\n+/).map((x) => x.trim()).filter(Boolean);
      const ko = s.getVoices().filter((v) => v.lang?.toLowerCase().startsWith("ko"));
      const v = ko.find((x) => /natural|online/i.test(x.name)) ?? ko.find((x) => /google/i.test(x.name)) ?? ko[0];
      for (const part of parts) { const u = new SpeechSynthesisUtterance(part); u.lang = "ko-KR"; u.rate = 1; if (v) u.voice = v; s.speak(u); }
    } catch { /* 무시 */ }
  }
  function toggleSpeak() { const n = !speak; setSpeak(n); try { localStorage.setItem("mini.speak", n ? "1" : "0"); if (!n) window.speechSynthesis?.cancel(); } catch { /* 무시 */ } }

  async function send(q: string, viaVoice = false) {
    const question = q.trim();
    if (!question || busy) return;
    const next: Msg[] = [...msgs, { role: "user", content: question }];
    setMsgs(next); setText(""); setBusy(true);
    try {
      const r = await fetch("/api/shop-mini", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ messages: next.filter((m) => !m.bad).map(({ role, content }) => ({ role, content })) }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) setMsgs([...next, { role: "assistant", content: j.error ?? "미니가 답하지 못했어요.", bad: true }]);
      else {
        setMsgs([...next, { role: "assistant", content: j.text, cards: j.cards ?? [] }]);
        if (Array.isArray(j.actions) && j.actions.length) { for (const a of j.actions) addToCart(a.id, a.qty || 1); setToast("장바구니에 담았어요"); }
        if (speak || viaVoice) say(j.text);
      }
    } catch { setMsgs([...next, { role: "assistant", content: "연결이 끊겼어요. 다시 시도해 주세요.", bad: true }]); }
    setBusy(false);
  }

  function mic() {
    if (listening) { rec.current?.stop(); return; }
    const w = window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec };
    const C = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!C) return;
    try { window.speechSynthesis?.cancel(); } catch { /* 무시 */ }
    const r = new C(); rec.current = r;
    r.lang = "ko-KR"; r.interimResults = true; r.continuous = false;
    let final = "";
    r.onresult = (e) => { let t = ""; for (let i = 0; i < e.results.length; i++) { t += e.results[i][0].transcript; if (e.results[i].isFinal) final = t; } setText(t); };
    r.onerror = (e) => { setListening(false); if (e.error === "not-allowed" || e.error === "service-not-allowed") setMsgs((m) => [...m, { role: "assistant", content: "마이크 사용이 막혀 있어요. 주소창 왼쪽 자물쇠에서 마이크를 허용해 주세요.", bad: true }]); };
    r.onend = () => { setListening(false); if (final.trim()) send(final, true); };
    setListening(true); r.start();
  }

  function addCard(c: Card) { if (c.soldout) return; addToCart(c.id, 1); setToast("장바구니에 담았어요"); }

  return (
    <>
      {open && (
        <div className="fixed inset-x-0 bottom-24 z-50 mx-auto flex max-h-[min(72vh,580px)] max-w-[456px] flex-col overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-2xl @3xl:inset-x-auto @3xl:right-6 @3xl:w-[390px]" role="dialog" aria-label="쇼핑 도우미 미니">
          <div className="flex items-center gap-2 bg-brand-700 px-4 py-3 text-white">
            <span className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-full bg-white"><img src={MINI_FACE} alt="미니" width={34} height={34} /></span>
            <div className="min-w-0 flex-1"><p className="text-sm font-semibold">미니</p><p className="text-[11px] text-white/70">뷰티웰 쇼핑 도우미</p></div>
            {canSpeak && tab === "chat" && <button onClick={toggleSpeak} aria-pressed={speak} title="답을 소리로 듣기" className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-white/40 ${speak ? "bg-white text-brand-700" : "text-white"}`}>{speak ? "소리 켬" : "소리 끔"}</button>}
            <button onClick={() => setOpen(false)} aria-label="닫기" className="grid size-8 place-items-center rounded-full hover:bg-white/15">✕</button>
          </div>

          <div className="flex gap-1 border-b border-neutral-200 bg-white px-2 pt-2 text-sm">
            <button onClick={() => setTab("chat")} className={`rounded-t-lg px-3 py-2 font-semibold ${tab === "chat" ? "bg-neutral-50 text-brand-700" : "text-neutral-400"}`}>상품 찾기</button>
            <button onClick={() => setTab("vip")} className={`rounded-t-lg px-3 py-2 font-semibold ${tab === "vip" ? "bg-neutral-50 text-brand-700" : "text-neutral-400"}`}>💜 VIP 인증 요청</button>
          </div>

          {tab === "chat" ? (
            <>
              <div ref={box} className="min-h-0 flex-1 space-y-2 overflow-y-auto bg-neutral-50 p-3 text-sm">
                <div className="max-w-[88%] rounded-2xl rounded-tl-sm bg-white px-3 py-2 shadow-sm">안녕하세요, 미니예요! 찾으시는 상품을 말씀해 주세요. 장바구니에 담아 드릴게요.</div>
                {!msgs.length && <div className="flex flex-wrap gap-1.5 pt-1">{QUICK.map((q) => <button key={q} onClick={() => send(q)} className="rounded-full bg-white px-3 py-1.5 text-xs text-brand-700 ring-1 ring-brand-200 hover:bg-brand-50">{q}</button>)}</div>}
                {msgs.map((m, i) => (
                  <div key={i}>
                    <div className={m.role === "user" ? "flex justify-end" : ""}>
                      <div className={`max-w-[88%] whitespace-pre-wrap rounded-2xl px-3 py-2 shadow-sm ${m.role === "user" ? "rounded-tr-sm bg-brand-600 text-white" : m.bad ? "rounded-tl-sm bg-red-50 text-red-700" : "rounded-tl-sm bg-white"}`}>{m.content}</div>
                    </div>
                    {!!m.cards?.length && (
                      <div className="mt-1.5 space-y-1.5">
                        {m.cards.map((c) => (
                          <div key={c.id} className="flex items-center gap-2 rounded-xl border border-neutral-200 bg-white p-2 shadow-sm">
                            <Link href={`/product/${c.id}`} onClick={() => setOpen(false)} className="shrink-0">
                              {c.thumbnail_url ? <img src={c.thumbnail_url} alt="" className="size-14 rounded-lg object-cover" /> : <span className="grid size-14 place-items-center rounded-lg bg-neutral-100 text-[10px] text-neutral-400">사진</span>}
                            </Link>
                            <div className="min-w-0 flex-1">
                              <Link href={`/product/${c.id}`} onClick={() => setOpen(false)} className="line-clamp-2 text-xs font-medium hover:text-brand-700">{c.name}</Link>
                              <p className="mt-0.5 text-xs">
                                {c.priceHidden ? <span className="text-neutral-400">로그인 후 가격 확인</span> : <span className="font-bold text-brand-700">{won(c.price)}</span>}
                                {!c.priceHidden && c.salon_price != null && <span className="ml-1 text-[11px] text-pink-500">VIP {won(c.salon_price)}</span>}
                                {c.priceHidden && c.hasVip && <span className="ml-1 text-[11px] text-pink-400">VIP가 있음</span>}
                              </p>
                            </div>
                            {c.soldout ? <span className="shrink-0 rounded-lg bg-neutral-100 px-2.5 py-1.5 text-xs text-neutral-400">품절</span>
                              : <button onClick={() => addCard(c)} className="shrink-0 rounded-lg bg-brand-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-brand-700">담기</button>}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
                {busy && <div className="max-w-[88%] rounded-2xl rounded-tl-sm bg-white px-3 py-2 text-neutral-400 shadow-sm">찾아보는 중…</div>}
              </div>
              <form onSubmit={(e) => { e.preventDefault(); send(text); }} className="flex items-end gap-2 border-t border-neutral-200 bg-white p-2.5">
                {canHear && <button type="button" onClick={mic} aria-pressed={listening} aria-label={listening ? "듣기 멈춤" : "말로 찾기"} className={`grid size-10 shrink-0 place-items-center rounded-full ${listening ? "animate-pulse bg-red-500 text-white" : "bg-neutral-100 text-neutral-700 hover:bg-neutral-200"}`}>
                  <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>
                </button>}
                <textarea ref={input} value={text} onChange={(e) => setText(e.target.value)} rows={1} maxLength={500} placeholder={listening ? "듣고 있어요…" : "무엇을 찾으세요?"}
                  onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(text); } }}
                  className="max-h-28 min-h-10 flex-1 resize-none rounded-xl border border-neutral-200 px-3 py-2 text-sm outline-none focus:border-brand-400" />
                <button disabled={busy || !text.trim()} className="h-10 shrink-0 rounded-xl bg-brand-600 px-3.5 text-sm font-semibold text-white disabled:opacity-40">보내기</button>
              </form>
            </>
          ) : (
            <VipForm onDone={() => setToast("인증 요청을 보냈어요")} />
          )}
          {toast && <div className="pointer-events-none absolute inset-x-0 bottom-20 flex justify-center"><span className="rounded-full bg-neutral-900/90 px-3 py-1.5 text-xs font-semibold text-white shadow-lg">{toast}</span></div>}
        </div>
      )}

      {/* 데스크톱용 열기 버튼 (모바일은 하단 탭바의 '미니' 버튼으로 엶) */}
      <button onClick={() => { setTab("chat"); setOpen(!open); }} aria-label={open ? "미니 닫기" : "쇼핑 도우미 미니 열기"} aria-expanded={open}
        className="fixed bottom-6 right-4 z-50 hidden size-16 place-items-center rounded-full bg-white shadow-xl ring-4 ring-brand-100 transition hover:scale-105 @3xl:grid">
        {open ? <span className="text-xl text-brand-700">✕</span> : <img src={MINI_FACE} alt="미니" width={52} height={52} />}
      </button>
    </>
  );
}

// 💜 뷰티웰 VIP 인증 요청 양식
function VipForm({ onDone }: { onDone: () => void }) {
  const [f, setF] = useState({ name: "", bw_id: "", welly: "무", salon_name: "", phone: "" });
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState("");
  const set = (k: keyof typeof f, v: string) => setF((o) => ({ ...o, [k]: v }));

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr("");
    if (!f.name.trim() || !f.bw_id.trim() || !f.salon_name.trim()) { setErr("성함·뷰티웰 아이디·매장명을 입력해 주세요."); return; }
    if (!file) { setErr("면허증(자격증) 사진을 올려 주세요."); return; }
    setBusy(true);
    try {
      // 1) 사진 올릴 주소 받기 → 저장소로 바로 업로드
      const up = await fetch("/api/vip-request/upload", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ contentType: file.type }) });
      const uj = await up.json().catch(() => ({}));
      if (!up.ok) throw new Error(uj.error ?? "사진 업로드에 실패했어요.");
      const put = await fetch(uj.signedUrl, { method: "PUT", headers: { "content-type": file.type }, body: file });
      if (!put.ok) throw new Error("사진 업로드에 실패했어요.");
      // 2) 신청 접수
      const r = await fetch("/api/vip-request", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: f.name, bw_id: f.bw_id, welly: f.welly === "유", salon_name: f.salon_name, phone: f.phone, license_path: uj.path }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error ?? "접수에 실패했어요.");
      setDone(true); onDone();
    } catch (e2) { setErr((e2 as Error).message); }
    setBusy(false);
  }

  if (done) return (
    <div className="flex-1 overflow-y-auto bg-neutral-50 p-5 text-center text-sm">
      <p className="text-3xl">💜</p>
      <p className="mt-2 font-semibold">인증 요청이 접수됐어요!</p>
      <p className="mt-1 text-neutral-500">담당자가 확인 후 승인해 드릴게요. 승인되면 VIP가로 구매하실 수 있어요.</p>
    </div>
  );

  const inp = "w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm outline-none focus:border-brand-400";
  return (
    <form onSubmit={submit} className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-neutral-50 p-4 text-sm">
      <p className="rounded-lg bg-brand-50 px-3 py-2 text-xs text-brand-700">안녕하세요 고객님 😊 아래 양식에 맞게 작성해 주세요. 담당자 확인 후 승인이 완료됩니다.</p>
      <label className="block"><span className="mb-1 block text-xs text-neutral-500">① 성함</span><input className={inp} value={f.name} onChange={(e) => set("name", e.target.value)} placeholder="홍길동" /></label>
      <label className="block"><span className="mb-1 block text-xs text-neutral-500">② 뷰티웰 아이디</span><input className={inp} value={f.bw_id} onChange={(e) => set("bw_id", e.target.value)} placeholder="가입하신 아이디" /></label>
      <div><span className="mb-1 block text-xs text-neutral-500">③ 웰리케어 사용</span>
        <div className="flex gap-2">
          {["유", "무"].map((v) => <button type="button" key={v} onClick={() => set("welly", v)} className={`rounded-lg px-4 py-2 font-semibold ring-1 ${f.welly === v ? "bg-brand-600 text-white ring-brand-600" : "text-neutral-600 ring-neutral-300"}`}>{v}</button>)}
        </div>
      </div>
      <label className="block"><span className="mb-1 block text-xs text-neutral-500">④ 매장명</span><input className={inp} value={f.salon_name} onChange={(e) => set("salon_name", e.target.value)} placeholder="매장 이름" /></label>
      <label className="block"><span className="mb-1 block text-xs text-neutral-500">연락처 (선택)</span><input className={inp} value={f.phone} onChange={(e) => set("phone", e.target.value)} placeholder="010-0000-0000" inputMode="tel" /></label>
      <div><span className="mb-1 block text-xs text-neutral-500">⑤ 면허증(자격증) 사진</span>
        <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="block w-full text-xs text-neutral-600 file:mr-2 file:rounded-lg file:border-0 file:bg-brand-600 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-white" />
        <p className="mt-1 text-[11px] text-neutral-400">피부·네일아트·애견미용 자격증 ⭕ / 사업자등록증 ❌</p>
        {file && <p className="mt-1 text-[11px] text-emerald-600">사진 선택됨: {file.name}</p>}
      </div>
      {err && <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-600">{err}</p>}
      <button disabled={busy || !file} className="w-full rounded-xl bg-brand-600 py-2.5 font-semibold text-white disabled:opacity-40">{busy ? "보내는 중…" : !file ? "면허증 사진을 올려 주세요" : "인증 요청 보내기"}</button>
      <p className="text-[11px] text-neutral-400">보내 주신 정보는 VIP 인증 확인에만 쓰이고, 담당자만 볼 수 있어요.</p>
    </form>
  );
}
