"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Brand, Category, Product } from "@/lib/types";
import { Msg, useApi } from "./Act";

function L({ l, children, wide }: { l: string; children: React.ReactNode; wide?: boolean }) {
  return <label className={`block text-xs text-neutral-600 ${wide ? "md:col-span-2" : ""}`}>{l}<div className="mt-1">{children}</div></label>;
}

// 사진 1장을 저장소에 올리고 공개 주소를 돌려줌 (큰 파일도 브라우저에서 바로 올림)
async function uploadImage(file: File): Promise<string> {
  const r = await fetch("/api/admin/upload", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ contentType: file.type }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.signedUrl) throw new Error(j.error ?? "업로드 주소를 받지 못했습니다");
  const fd = new FormData();
  fd.append("cacheControl", "31536000");
  fd.append("", file);
  const u = await fetch(j.signedUrl, { method: "PUT", headers: { "x-upsert": "false" }, body: fd });
  if (!u.ok) throw new Error(`사진 올리기 실패 (${u.status})`);
  return j.publicUrl as string;
}

export default function ProductForm({ p, categories, brands: brandList }: { p?: Product | null; categories: Category[]; brands: Brand[] }) {
  const router = useRouter();
  const { call, msg, busy } = useApi();
  const [brands, setBrands] = useState(brandList);
  const [newBrand, setNewBrand] = useState("");
  const [upMsg, setUpMsg] = useState("");
  const [f, setF] = useState({
    sku: p?.sku ?? "", name: p?.name ?? "", category_id: p?.category_id ?? categories[0]?.id ?? "", brand_id: p?.brand_id ?? "",
    model_no: p?.model_no ?? "", consumer_price: p?.consumer_price ?? "", price: p?.price ?? "", salon_price: p?.salon_price ?? "",
    stock: p?.stock ?? 0, summary: p?.summary ?? "", description: p?.description ?? "", thumbnail_url: p?.thumbnail_url ?? "", images: (p?.images ?? []) as string[],
    opt_name: p?.options?.name ?? "사이즈", opt_values: (p?.options?.values ?? []).join("\n"),
    status: p?.status && p.status !== "cancelled" ? p.status : "draft", is_best: p?.is_best ?? false, is_new: p?.is_new ?? false, is_timesale: p?.is_timesale ?? false, vip_only: p?.vip_only ?? false,
  });
  const set = (k: string, v: unknown) => setF({ ...f, [k]: v });
  const inp = "w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm bg-white";

  const addBrand = async () => {
    const name = newBrand.trim(); if (!name) return;
    const r = await fetch("/api/admin/brands", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.brand) { setUpMsg(j.error ?? "브랜드 추가 실패"); return; }
    setBrands((bs) => (bs.some((b) => b.id === j.brand.id) ? bs : [...bs, j.brand]));
    setF((x) => ({ ...x, brand_id: j.brand.id })); setNewBrand(""); setUpMsg(`브랜드 「${j.brand.name}」 선택됨`);
  };
  const pickThumb = async (file?: File) => {
    if (!file) return;
    setUpMsg("대표 이미지 올리는 중…");
    try { const url = await uploadImage(file); setF((x) => ({ ...x, thumbnail_url: url })); setUpMsg("대표 이미지 올림 (아래 ‘상품 등록/수정 저장’을 눌러야 반영됩니다)"); }
    catch (e) { setUpMsg((e as Error).message); }
  };
  const pickDetails = async (files: FileList | null) => {
    if (!files || !files.length) return;
    const list = Array.from(files).sort((a, b) => a.name.localeCompare(b.name, "ko", { numeric: true }));
    const urls: string[] = [];
    for (let i = 0; i < list.length; i++) {
      setUpMsg(`상세 이미지 올리는 중… (${i + 1}/${list.length})`);
      try { urls.push(await uploadImage(list[i])); } catch (e) { setUpMsg(`${list[i].name}: ${(e as Error).message}`); break; }
    }
    if (urls.length) { setF((x) => ({ ...x, images: [...x.images, ...urls] })); setUpMsg(`상세 이미지 ${urls.length}장 올림 (저장을 눌러야 반영됩니다)`); }
  };
  const moveImg = (i: number, d: number) => setF((x) => { const a = [...x.images]; const j = i + d; if (j < 0 || j >= a.length) return x; [a[i], a[j]] = [a[j], a[i]]; return { ...x, images: a }; });
  const delImg = (i: number) => setF((x) => ({ ...x, images: x.images.filter((_, k) => k !== i) }));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const { opt_name, opt_values, ...rest } = f;
    // 옵션: 값을 넣었거나 원래 옵션이 있던 상품만 보냄 (빈 값으로 저장하면 옵션 없음)
    const hasOpt = opt_values.trim() !== "" || !!p?.options;
    const body = { ...rest, brand_id: f.brand_id || null, ...(hasOpt ? { options: { name: opt_name, values: opt_values } } : {}) };
    const r = await call(p ? `/api/admin/products/${p.id}` : "/api/admin/products", p ? "PATCH" : "POST", body);
    if (r.ok && !p && !r.data.mock) router.push(`/admin/products/${r.data.id}`);
  };

  return (
    <form onSubmit={save} className="rounded-xl bg-white border border-neutral-200 p-5 grid gap-4 md:grid-cols-2">
      <L l="상품명 *" wide><input className={inp} required value={f.name} onChange={(e) => set("name", e.target.value)} /></L>
      <L l="상품코드(SKU)"><input className={inp} value={f.sku} onChange={(e) => set("sku", e.target.value)} placeholder="엑셀 대량수정 시 기준" /></L>
      <L l="모델명"><input className={inp} value={f.model_no} onChange={(e) => set("model_no", e.target.value)} /></L>
      <L l="카테고리 *"><select className={inp} value={f.category_id} onChange={(e) => set("category_id", Number(e.target.value))}>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></L>
      <L l="브랜드"><select className={inp} value={f.brand_id} onChange={(e) => set("brand_id", e.target.value ? Number(e.target.value) : "")}><option value="">선택 안 함</option>{brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></L>
      <L l="새 브랜드 추가" wide><div className="flex gap-2"><input className={inp} value={newBrand} onChange={(e) => setNewBrand(e.target.value)} placeholder="목록에 없는 브랜드 이름 (예: 바다가)" /><button type="button" onClick={addBrand} className="shrink-0 rounded-lg border border-neutral-300 px-4 text-sm font-medium">추가</button></div></L>
      <L l="소비자가"><input className={inp} type="number" value={f.consumer_price} onChange={(e) => set("consumer_price", e.target.value)} /></L>
      <L l="판매가 (일반회원) *"><input className={inp} type="number" required value={f.price} onChange={(e) => set("price", e.target.value)} /></L>
      <L l="VIP가"><input className={inp} type="number" value={f.salon_price} onChange={(e) => set("salon_price", e.target.value)} /></L>
      <L l="재고"><input className={inp} type="number" value={f.stock} onChange={(e) => set("stock", e.target.value)} /></L>
      <L l="옵션 (선택 · 예: 사이즈) — 비워 두면 옵션 없는 상품" wide>
        <div className="grid gap-2 md:grid-cols-[160px_1fr]">
          <input className={inp} value={f.opt_name} onChange={(e) => set("opt_name", e.target.value)} placeholder="옵션 이름 (예: 사이즈)" aria-label="옵션 이름" />
          <textarea className={inp} rows={3} value={f.opt_values} onChange={(e) => set("opt_values", e.target.value)} placeholder={"옵션 값을 한 줄에 하나씩 (예:\n6.5인치\n7인치)"} aria-label="옵션 값" />
        </div>
        <p className="mt-1 text-[11px] text-neutral-400">옵션별 가격은 같습니다. 고객은 상품 페이지에서 하나를 골라야 장바구니에 담을 수 있고, 주문내역에는 「상품명 [사이즈: 7인치]」로 남습니다.</p>
      </L>
      <L l="요약설명" wide><input className={inp} value={f.summary} onChange={(e) => set("summary", e.target.value)} /></L>
      <L l="대표 이미지 (썸네일)" wide>
        <div className="flex items-center gap-3">
          {f.thumbnail_url ? <img src={f.thumbnail_url} alt="" className="size-20 rounded-lg border object-cover" /> : <div className="size-20 rounded-lg border border-dashed grid place-items-center text-[11px] text-neutral-400">없음</div>}
          <div className="grid gap-1.5">
            <input type="file" accept="image/*" onChange={(e) => { pickThumb(e.target.files?.[0]); e.target.value = ""; }} className="text-sm" />
            {f.thumbnail_url && <button type="button" onClick={() => set("thumbnail_url", "")} className="text-xs text-red-600 text-left">대표 이미지 지우기</button>}
          </div>
        </div>
      </L>
      <L l="상세페이지 이미지 (여러 장 한 번에 선택 · 파일 이름 순서대로 위에서 아래로 보입니다)" wide>
        <input type="file" accept="image/*" multiple onChange={(e) => { pickDetails(e.target.files); e.target.value = ""; }} className="text-sm" />
        {f.images.length > 0 && (
          <ul className="mt-3 grid gap-2">
            {f.images.map((u, i) => (
              <li key={u + i} className="flex items-center gap-3 rounded-lg border border-neutral-200 p-2">
                <span className="w-6 text-center text-xs text-neutral-400">{i + 1}</span>
                <img src={u} alt="" className="h-16 w-24 rounded object-cover border" />
                <div className="ml-auto flex gap-1 text-xs">
                  <button type="button" onClick={() => moveImg(i, -1)} className="rounded border px-2 py-1">▲</button>
                  <button type="button" onClick={() => moveImg(i, 1)} className="rounded border px-2 py-1">▼</button>
                  <button type="button" onClick={() => delImg(i)} className="rounded border px-2 py-1 text-red-600">삭제</button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </L>
      {upMsg && <p className="md:col-span-2 text-xs text-brand-700">{upMsg}</p>}
      <L l="상세 글 설명 (선택)" wide><textarea className={inp} rows={4} value={f.description} onChange={(e) => set("description", e.target.value)} /></L>
      <L l="판매상태"><select className={inp} value={f.status} onChange={(e) => set("status", e.target.value)}>
        <option value="draft">임시저장</option><option value="active">판매중</option><option value="soldout">품절</option><option value="hidden">숨김</option></select></L>
      <div className="flex flex-wrap gap-4 items-end text-sm">
        {[["is_best", "BEST"], ["is_new", "NEW"], ["is_timesale", "반짝할인"], ["vip_only", "VIP 전용"]].map(([k, l]) => (
          <label key={k} className="flex items-center gap-1.5"><input type="checkbox" className="accent-brand-600" checked={!!(f as Record<string, unknown>)[k]} onChange={(e) => set(k, e.target.checked)} />{l}</label>
        ))}
      </div>
      <div className="md:col-span-2 flex items-center gap-3">
        <button disabled={busy} className="rounded-lg bg-brand-600 text-white px-5 py-2.5 text-sm font-semibold disabled:opacity-50">{p ? "수정 저장" : "상품 등록"}</button>
        <Msg m={msg} />
      </div>
    </form>
  );
}
