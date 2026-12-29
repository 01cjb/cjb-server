import { dt } from "@/lib/fmt";
import { listPm, PM_STATUS } from "@/lib/work/pm";

// 지시함 — Claude(기술 AI PM)가 자동으로 남기는 작업 기록(pm_directives)을 읽기 전용으로 보여줌.
// 정산 등 Claude가 한 일과 결과를 대표·직원이 화면에서 확인할 수 있게 함. 고객 개인정보는 기록하지 않음.
const TONE: Record<string, string> = { open: "bg-amber-50 text-amber-700", doing: "bg-sky-50 text-sky-700", done: "bg-emerald-50 text-emerald-700", hold: "bg-neutral-100 text-neutral-500" };

export default async function PmSection() {
  const list = await listPm({ days: 30 });
  const open = list.filter((p) => p.status === "open" || p.status === "doing").length;
  return (
    <section className="mt-8">
      <h3 className="mb-2 text-sm font-semibold">지시함 — Claude 작업 기록 <span className="font-normal text-neutral-400">최근 30일 · 진행 중 {open}건</span></h3>
      <p className="mb-4 rounded-lg border border-dashed border-neutral-300 bg-white px-3 py-2 text-xs text-neutral-500">Claude(기술 AI PM)가 정산 등 작업을 할 때마다 자동으로 남기는 기록입니다. 고객 이름·연락처·주소는 적지 않습니다.</p>
      {list.length ? (
        <ul className="space-y-2">
          {list.map((p) => (
            <li key={p.id} className="rounded-xl border border-neutral-200 bg-white p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${TONE[p.status]}`}>{PM_STATUS[p.status]}</span>
                <p className="font-semibold">{p.title}</p>
              </div>
              <p className="mt-1 text-xs text-neutral-500">{p.requested_by ?? "Claude"} · {dt(p.created_at)}</p>
              {p.result && <p className="mt-2 whitespace-pre-wrap rounded-lg bg-neutral-50 p-3 text-sm text-neutral-700">{p.result}</p>}
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-xl border border-dashed border-neutral-200 bg-white p-6 text-center text-sm text-neutral-500">아직 기록이 없습니다.</p>
      )}
    </section>
  );
}
