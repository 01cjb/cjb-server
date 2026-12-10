"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useRef, useState } from "react";

// 로젠 엑셀 주고받기: 사방넷 엑셀 올리기 + 날짜별 로젠 양식 다운로드
export default function LogenExcel({ date, counts }: { date: string; counts: { channel: string; label: string; count: number }[] }) {
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  const file = useRef<HTMLInputElement>(null);
  const settle = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [src, setSrc] = useState<"sabangnet" | "vuka" | "slip">("sabangnet");
  const [msg, setMsg] = useState<{ t: string; bad?: boolean } | null>(null);
  const total = counts.reduce((n, c) => n + c.count, 0);

  function setDate(d: string) {
    const p = new URLSearchParams(sp.toString()); p.set("d", d);
    router.replace(`${path}?${p}`);
  }
  async function upload() {
    const f = file.current?.files?.[0];
    if (!f) return setMsg({ t: src === "slip" ? "로젠에서 엑셀저장한 송장 파일을 선택하세요." : src === "vuka" ? "뷰카에서 엑셀출력한 파일을 선택하세요." : "사방넷에서 받은 「로젠택배 양식」 엑셀을 선택하세요.", bad: true });
    setBusy(true); setMsg(null);
    const fd = new FormData(); fd.set("file", f); fd.set("date", date); fd.set("source", src);
    const sf = src === "sabangnet" ? settle.current?.files?.[0] : null;
    if (sf) fd.set("settle", sf);
    const r = await fetch("/api/work/waybill/import", { method: "POST", body: fd });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) return setMsg({ t: j.error ?? "올리기 실패", bad: true });
    if (file.current) file.current.value = "";
    if (settle.current) settle.current.value = "";
    setMsg({ t: j.source === "slip"
      ? `송장 ${j.total}줄 중 ${j.matched}줄 짝지음 · 주문 ${j.orders}건을 배송중으로 바꿈${j.errors?.length ? ` · ${j.errors[0]}` : ""}`
      : j.source === "vuka"
      ? `뷰카 주문 ${j.orders}건 저장 (상품 ${j.total}줄) · 출고 대기 ${j.pending}건 · 이미 배송중 ${j.shipped}건${j.skipped ? ` · 건너뜀 ${j.skipped}줄` : ""}`
      : `사방넷 주문 ${j.saved}건 저장 (${j.date})${j.priced != null ? ` · 금액 ${j.priced}건 ${Number(j.amount).toLocaleString()}원` : " · 금액 없음(정산양식을 함께 올리면 금액이 들어갑니다)"}${j.skipped ? ` · 건너뜀 ${j.skipped}건` : ""}${j.errors?.length ? ` · ${j.errors[0]}` : ""}` });
    router.refresh();
  }

  return (
    <section className="mb-8 rounded-xl border border-neutral-200 bg-white p-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-base font-bold">로젠 송장 엑셀</h2>
          <p className="text-xs text-neutral-500">사방넷·뷰카·카페24·뷰티웰 출고 주문을 사방넷과 같은 로젠 양식으로 내려받아 로젠 사이트에 올리세요.</p>
        </div>
        <label className="text-xs text-neutral-500">출고일
          <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} className="ml-2 rounded-lg border border-neutral-200 px-2 py-1.5 text-sm text-neutral-800" />
        </label>
      </div>

      <div className="mt-4 grid gap-3 md:grid-cols-2">
        <div className="rounded-lg bg-neutral-50 p-3">
          <p className="text-sm font-semibold">① 엑셀 올리기</p>
          <div className="mt-1 flex gap-3 text-sm">
            {([["sabangnet", "사방넷 주문"], ["vuka", "뷰카 주문"], ["slip", "로젠 송장번호"]] as const).map(([k, l]) => (
              <label key={k} className="flex items-center gap-1"><input type="radio" name="src" checked={src === k} onChange={() => setSrc(k)} />{l}</label>
            ))}
          </div>
          <p className="mt-0.5 text-xs text-neutral-500">{src === "slip"
            ? "로젠 예약관리 → 주문등록/출력(복수건) → 조회 → 엑셀저장 파일. 송장번호가 붙은 사방넷·뷰카 주문이 「배송중」으로 바뀝니다. 출고일과 상관없이 최근 30일 주문에서 찾습니다."
            : src === "vuka"
            ? "뷰카 「배송(준비)중」 또는 「주문현황」 → 엑셀출력 파일. 송장번호가 있는 주문은 배송중으로 저장돼 출고 목록에서 빠집니다."
            : "사방넷 주문서확인처리 → 다운로드 「로젠택배 양식」 파일. 같은 날 받은 「정산양식」을 함께 올리면 주문 금액도 들어갑니다. 같은 주문번호는 덮어씁니다."}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <input ref={file} type="file" accept=".xlsx" className="max-w-[220px] text-xs" />
            {src === "sabangnet" && <label className="flex items-center gap-1 text-xs text-neutral-500">정산양식(금액용·선택)<input ref={settle} type="file" accept=".xlsx" className="max-w-[200px] text-xs" /></label>}
            <button onClick={upload} disabled={busy} className="rounded-lg px-3 py-1.5 text-sm font-semibold text-brand-700 ring-1 ring-brand-300 disabled:opacity-40">{busy ? "올리는 중…" : "올리기"}</button>
          </div>
        </div>
        <div className="rounded-lg bg-neutral-50 p-3">
          <p className="text-sm font-semibold">② 로젠 양식 다운로드 <span className="font-normal text-neutral-500">{date}</span></p>
          <p className="mt-0.5 text-xs text-neutral-500">
            {total ? counts.map((c) => `${c.label} ${c.count}건`).join(" · ") : "이 날짜에 출고할 주문이 없습니다 (결제완료·배송준비, 송장번호 없는 주문)"}
          </p>
          <a href={total ? `/api/work/waybill/export?date=${date}` : undefined} aria-disabled={!total}
            className={`mt-2 inline-block rounded-lg px-3 py-1.5 text-sm font-semibold text-white ${total ? "bg-brand-600" : "pointer-events-none bg-neutral-300"}`}>
            엑셀 다운로드 ({total}건)
          </a>
        </div>
      </div>
      {msg && <p className={`mt-3 rounded-lg px-3 py-2 text-sm ${msg.bad ? "bg-rose-50 text-rose-700" : "bg-emerald-50 text-emerald-800"}`}>{msg.t}</p>}
    </section>
  );
}
