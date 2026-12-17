import { NextResponse } from "next/server";
import { adminEnabled, createServiceClient, currentUser } from "@/lib/auth";
import { allow, clientIp } from "@/lib/shop/limit";

// POST /api/vip-request — 뷰티웰 VIP(미용실회원) 인증 요청 (소비자가 미니에서 신청)
// 양식: ① 성함 ② 뷰티웰 아이디 ③ 웰리케어 사용(유/무) ④ 매장명 ⑤ 면허증(자격증) 사진
export async function POST(req: Request) {
  const ip = clientIp(req);
  if (!allow(`vip:${ip}`, 5, 10 * 60_000)) return NextResponse.json({ error: "요청이 많습니다. 잠시 뒤 다시 신청해 주세요." }, { status: 429 });

  const b = await req.json().catch(() => null);
  const name = String(b?.name ?? "").trim();
  const bw_id = String(b?.bw_id ?? "").trim();
  const salon_name = String(b?.salon_name ?? "").trim();
  const welly = b?.welly === true || b?.welly === "유" || b?.welly === "Y";
  const license_path = b?.license_path ? String(b.license_path).trim() : null;
  const phone = b?.phone ? String(b.phone).trim().slice(0, 30) : null;
  if (!name || !bw_id || !salon_name) return NextResponse.json({ error: "성함·뷰티웰 아이디·매장명을 입력해 주세요." }, { status: 400 });
  if (!license_path) return NextResponse.json({ error: "면허증(자격증) 사진을 올려 주세요." }, { status: 400 });
  if (name.length > 40 || bw_id.length > 60 || salon_name.length > 80) return NextResponse.json({ error: "입력이 너무 깁니다." }, { status: 400 });

  if (!adminEnabled()) return NextResponse.json({ ok: true, mock: true, status: "pending" });
  const me = await currentUser();
  const { error } = await createServiceClient().from("vip_requests").insert({
    user_id: me.id, name, bw_id, salon_name, welly, license_path, phone,
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, status: "pending" });
}
