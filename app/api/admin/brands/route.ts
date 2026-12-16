import { NextResponse } from "next/server";
import { mockSaved, requireAdminApi } from "@/lib/admin/guard";
import { createServiceClient } from "@/lib/auth";

// POST /api/admin/brands { name } — 브랜드 추가 (이미 있으면 그 브랜드를 돌려줌)
export async function POST(req: Request) {
  const { admin, deny } = await requireAdminApi(); if (deny) return deny;
  const name = String((await req.json().catch(() => ({}))).name ?? "").trim();
  if (!name || name.length > 40) return NextResponse.json({ error: "브랜드 이름을 확인하세요" }, { status: 400 });
  if (admin.mock) return mockSaved({ id: 999, name });
  const db = createServiceClient();
  const { data: ex } = await db.from("brands").select("id,name,slug,sort").eq("name", name).maybeSingle();
  if (ex) return NextResponse.json({ ok: true, brand: ex });
  const { data: last } = await db.from("brands").select("sort").order("sort", { ascending: false }).limit(1).maybeSingle();
  const slug = `b${Date.now().toString(36)}`;
  const { data, error } = await db.from("brands").insert({ name, slug, sort: (last?.sort ?? 0) + 1 }).select("id,name,slug,sort").single();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true, brand: data });
}
