"use client";
import { useEffect, useState } from "react";

type Req = { id: number; date: string; slips: string[]; firms: string[]; status: string; result: string | null; by: string | null; at: string };
const FIRMS = ["밀본", "FEEL", "예스뷰티"];
const STATUS: Record<string, { t: string; c: string }> = {
  open: { t: "대기중", c: "bg-amber-50 text-amber-800" },
  doing: { t: "진행중", c: "bg-blue-50 text-blue-700" },
  done: { t: "완료", c: "bg-emerald-50 text-emerald-800" },
  hold: { t: "보류", c: "bg-neutral-100 text-neutral-600" },
};

// 송장 등록 요청: 출고 금지 송장번호를 적고 버튼을 누르면 Claude가 로젠 엑셀 받기부터 사방넷 송신까지 진행합니다.
export default function WaybillRequest({ date }: { date: string }) {
  const [slips, setSlips] = useState("");
  const [firms, setFirms] = useState<string[]>(["밀본", "FEEL"]);
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ t: string; bad?: boolean } | null>(null);
  const [list, setList] = useState<Req[]>([]);

  const parts = slips.split(/[\n,;\s]+/).map((x) => x.trim()).filter(Boolean);
  const bad = parts.filter((s) => !/^\d{10,12}$/.test(s.replace(/-/g, "")));
  const count = new Set(parts.filter((s) => !bad.includes(s)).map((s) => s.replace(/-/g, ""))).size;

  async function load() {
    const r = await fetch("/api/work/waybill/request", { cache: "no-store" });
    if (r.ok) setList((await r.json()).items ?? []);
  }
  useEffect(() => { load(); }, []);

  async function send() {
    setBusy(true); setMsg(null);
    const r = await fetch("/api/work/waybill/request", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ date, slips, firms }) });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) return setMsg({ t: j.error ?? "요청하지 못했습니다.", bad: true });
    setSlips(""); setAgree(false);
    setMsg({ t: `요청이 접수되었습니다 (${date} · 출고 금지 송장 ${j.count}개). 대화창에서 「송장 등록해」라고 하시면 바로 시작하고, 아니면 정해진 시간에 확인해 진행합니다.` });
    load();
  }

  return (
    <section className="mb-8 rounded-xl border border-neutral-200 bg-white p-4">
      <h2 className="text-base font-bold">송장 등록 요청</h2>
      <p className="text-xs text-neutral-500">로젠 엑셀 받기 → 사방넷 대량·건별 입력 → 쇼핑몰 송신을 Claude가 진행합니다. 출고하면 안 되는 송장번호가 있으면 아래에 적어 주세요. ({date})</p>

      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <div>
          <label className="text-sm font-semibold" htmlFor="wb-ban">출고 금지 송장번호</label>
          <textarea id="wb-ban" value={slips} onChange={(e) => setSlips(e.target.value)} rows={5} placeholder={"한 줄에 하나씩 또는 쉼표로 구분\n예) 457-8050-9806"}
            className="mt-1 w-full rounded-lg border border-neutral-200 px-3 py-2 font-mono text-sm" />
          <p className="mt-1 text-xs text-neutral-500">입력된 송장번호 <b className="text-neutral-800">{count}</b>개 · 하이픈(-)은 있어도 없어도 됩니다.</p>
          {bad.length > 0 && <p className="mt-1 text-xs text-rose-600">송장번호 형식이 아닌 항목: {bad.slice(0, 5).join(", ")}</p>}
        </div>
        <div>
          <p className="text-sm font-semibold">제외 업체</p>
          <div className="mt-1 flex flex-wrap gap-2">
            {FIRMS.map((f) => (
              <label key={f} className="flex items-center gap-1 rounded-full border border-neutral-200 px-3 py-1.5 text-sm">
                <input type="checkbox" checked={firms.includes(f)} onChange={(e) => setFirms(e.target.checked ? [...firms, f] : firms.filter((x) => x !== f))} />{f === "예스뷰티" ? "예스뷰티(직배)" : f}
              </label>
            ))}
          </div>
          <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">시작 전에 크롬에서 <b>로젠</b>과 <b>사방넷</b>에 로그인해 두세요. 로그인이 풀려 있으면 중간에 멈춥니다. 비밀번호는 Claude가 입력하지 않습니다.</p>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <label className="flex items-center gap-1 text-sm"><input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />쇼핑몰 송신까지 진행하는 것에 동의합니다</label>
        <button onClick={send} disabled={busy || !agree || bad.length > 0} className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">{busy ? "접수 중…" : "송장 등록 요청"}</button>
      </div>
      {msg && <p className={`mt-3 rounded-lg px-3 py-2 text-sm ${msg.bad ? "bg-rose-50 text-rose-700" : "bg-emerald-50 text-emerald-800"}`}>{msg.t}</p>}

      {list.length > 0 && (
        <div className="mt-4">
          <p className="mb-1 text-sm font-semibold">최근 요청</p>
          <table className="w-full text-left text-xs">
            <thead className="text-neutral-500"><tr><th className="py-1">날짜</th><th>제외 송장</th><th>제외 업체</th><th>요청</th><th>상태</th><th>결과</th></tr></thead>
            <tbody>
              {list.map((r) => (
                <tr key={r.id} className="border-t border-neutral-100">
                  <td className="py-1">{r.date.slice(5)}</td><td>{r.slips.length}개</td><td>{r.firms.join("·") || "-"}</td><td>{r.by ?? "-"}</td>
                  <td><span className={`rounded-full px-2 py-0.5 font-semibold ${(STATUS[r.status] ?? STATUS.hold).c}`}>{(STATUS[r.status] ?? STATUS.hold).t}</span></td>
                  <td className="max-w-[220px] truncate" title={r.result ?? ""}>{r.result ?? ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-1 text-[11px] text-neutral-400">고객 이름·전화번호·주소는 이 목록에 저장하지 않습니다.</p>
        </div>
      )}
    </section>
  );
}
