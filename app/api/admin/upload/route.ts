import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/admin/guard";
import { createServiceClient } from "@/lib/auth";

const BUCKET = "product-images";
const OK_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];

// POST /api/admin/upload { filename, contentType } — 사진을 브라우저에서 저장소로 바로 올릴 수 있는 1회용 주소를 발급
// (서버를 거치지 않으므로 큰 상세페이지 이미지도 올라갑니다)
export async function POST(req: Request) {
  const { admin, deny } = await requireAdminApi(); if (deny) return deny;
  if (admin.mock) return NextResponse.json({ error: "목업 모드에서는 사진을 올릴 수 없습니다." }, { status: 400 });
  const b = await req.json().catch(() => ({}));
  const type = String(b.contentType ?? "");
  if (!OK_TYPES.includes(type)) return NextResponse.json({ error: "JPG·PNG·WEBP 사진만 올릴 수 있습니다." }, { status: 400 });
  const ext = type === "image/png" ? "png" : type === "image/webp" ? "webp" : type === "image/gif" ? "gif" : "jpg";
  const path = `p/${new Date().toISOString().slice(0, 7)}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const db = createServiceClient();
  const made = await db.storage.createBucket(BUCKET, { public: true });
  if (made.error && !/already exists|duplicate/i.test(made.error.message)) return NextResponse.json({ error: made.error.message }, { status: 400 });
  const { data, error } = await db.storage.from(BUCKET).createSignedUploadUrl(path);
  if (error || !data) return NextResponse.json({ error: error?.message ?? "업로드 주소 발급 실패" }, { status: 400 });
  const publicUrl = db.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
  return NextResponse.json({ ok: true, signedUrl: data.signedUrl, publicUrl });
}
