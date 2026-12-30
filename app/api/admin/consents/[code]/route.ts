import { NextResponse } from "next/server";
import { mockSaved, requireAdminApi } from "@/lib/admin/guard";
import { createServiceClient } from "@/lib/auth";

const CODES = ["terms", "privacy", "privacy_third", "marketing"];

// PATCH /api/admin/consents/[code] { body } — 약관·동의 문서 본문 수정 (관리자만). 가장 최근 시행 버전의 본문을 바꿉니다.
export async function PATCH(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { admin, deny } = await requireAdminApi(); if (deny) return deny;
  const { code } = await params;
  if (!CODES.includes(code)) return NextResponse.json({ error: "문서 종류를 확인하세요." }, { status: 400 });
  const b = await req.json().catch(() => ({}));
  const body = String(b.body ?? "").trim();
  if (body.length < 20 || body.length > 100000) return NextResponse.json({ error: "본문 길이를 확인하세요 (20자 이상, 10만자 이하)." }, { status: 400 });
  if (admin.mock) return mockSaved();
  const db = createServiceClient();
  const { data: doc } = await db.from("consent_documents").select("id, version").eq("code", code).order("effective_at", { ascending: false }).limit(1).maybeSingle();
  if (!doc) return NextResponse.json({ error: "문서를 찾지 못했습니다." }, { status: 404 });
  const { error } = await db.from("consent_documents").update({ body }).eq("id", doc.id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true, id: doc.id, version: doc.version, length: body.length });
}
