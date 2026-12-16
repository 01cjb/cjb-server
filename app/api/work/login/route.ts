import { NextResponse } from "next/server";
import { login, loginTest, sessionCookie } from "@/lib/work/auth";

export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  // 테스트 계정 입장 — PIN 없이 들어가지만 SKU 목록만 볼 수 있음 (lib/work/auth.ts 의 TEST_MENUS)
  if (b.test === true) {
    const t = await loginTest();
    if (!t.ok) return NextResponse.json({ error: t.error }, { status: t.status });
    const res = NextResponse.json({ ok: true, name: "테스트 계정" });
    res.cookies.set(sessionCookie(t.token));
    return res;
  }
  const r = await login(String(b.name ?? ""), String(b.phone ?? ""), String(b.pin ?? ""));
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status });
  const res = NextResponse.json({ ok: true, name: r.user.name });
  res.cookies.set(sessionCookie(r.token));
  return res;
}
