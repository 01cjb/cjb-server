"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

// VIP 인증 요청 승인·반려 버튼 (대기 상태일 때만)
export function VipActions({ id, status }: { id: number; status: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [memo, setMemo] = useState("");

  async function send(body: Record<string, unknown>) {
    setBusy(true);
    const r = await fetch(`/api/work/vip/${id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    setBusy(false);
    if (!r.ok) { const j = await r.json().catch(() => ({})); alert(j.error ?? "처리하지 못했습니다."); return; }
    setRejecting(false); setMemo(""); router.refresh();
  }

  if (status === "approved") return <span className="text-xs font-semibold text-emerald-600">승인됨</span>;
  if (status === "rejected") return <span className="text-xs font-semibold text-rose-500">반려됨</span>;

  return (
    <div className="flex flex-col items-end gap-1">
      {!rejecting ? (
        <div className="flex gap-1">
          <button disabled={busy} onClick={() => send({ status: "approved" })} className="rounded-md bg-emerald-600 px-3 py-1 text-xs font-semibold text-white disabled:opacity-40">승인</button>
          <button disabled={busy} onClick={() => setRejecting(true)} className="rounded-md px-3 py-1 text-xs font-semibold text-rose-600 ring-1 ring-rose-200">반려</button>
        </div>
      ) : (
        <div className="flex flex-col items-end gap-1">
          <input value={memo} onChange={(e) => setMemo(e.target.value)} placeholder="반려 사유" className="w-40 rounded-md border border-neutral-300 px-2 py-1 text-xs" />
          <div className="flex gap-1">
            <button disabled={busy || !memo.trim()} onClick={() => send({ status: "rejected", memo })} className="rounded-md bg-rose-600 px-3 py-1 text-xs font-semibold text-white disabled:opacity-40">반려 확인</button>
            <button onClick={() => { setRejecting(false); setMemo(""); }} className="rounded-md px-2 py-1 text-xs text-neutral-500">취소</button>
          </div>
        </div>
      )}
    </div>
  );
}
