import { NextResponse } from "next/server";
import { adminEnabled, createServiceClient } from "@/lib/auth";
import { allow, clientIp } from "@/lib/shop/limit";

const BUCKET = "vip-docs"; // 면허증 사진 — 비공개 저장소(개인정보). 업무 시스템에서 1회용 주소로만 열람
const OK_TYPES = ["image/jpeg", "image/png", "image/webp"];

// POST /api/vip-request/upload { contentType } — 면허증 사진을 브라우저에서 저장소로 바로 올릴 1회용 주소 발급
export async function POST(req: Request) {
  const ip = clientIp(req);
  if (!allow(`vipup:${ip}`, 10, 10 * 60_000)) return NextResponse.json({ error: "요청이 많습니다. 잠시 뒤 다시 시도해 주세요." }, { status: 429 });

  if (!adminEnabled()) return NextResponse.json({ error: "지금은 사진을 올릴 수 없습니다." }, { status: 400 });
  const b = await req.json().catch(() => ({}));
  const type = String(b.contentType ?? "");
  if (!OK_TYPES.includes(type)) return NextResponse.json({ error: "JPG·PNG·WEBP 사진만 올릴 수 있습니다." }, { status: 400 });
  const ext = type === "image/png" ? "png" : type === "image/webp" ? "webp" : "jpg";
  const path = `${new Date().toISOString().slice(0, 7)}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const db = createServiceClient();
  const made = await db.storage.createBucket(BUCKET, { public: false });
  if (made.error && !/already exists|duplicate/i.test(made.error.message)) return NextResponse.json({ error: made.error.message }, { status: 400 });
  const { data, error } = await db.storage.from(BUCKET).createSignedUploadUrl(path);
  if (error || !data) return NextResponse.json({ error: error?.message ?? "업로드 주소 발급 실패" }, { status: 400 });
  return NextResponse.json({ ok: true, signedUrl: data.signedUrl, path });
}
