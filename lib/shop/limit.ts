import "server-only";

// 공개 API(미니·VIP 인증 요청)용 간단한 IP 횟수 제한 — 외부에서 우리 AI·저장소를 남용하지 못하게.
// 서버 메모리에만 두므로 인스턴스가 여러 개면 완벽하진 않지만, 과용을 막는 1차 방어로 충분.

export function clientIp(req: Request): string {
  const h = req.headers;
  const xff = h.get("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim();
  return h.get("x-real-ip") ?? h.get("cf-connecting-ip") ?? "unknown";
}

const buckets: Map<string, number[]> = ((globalThis as Record<string, unknown>).__cjbLimit ??= new Map()) as never;

// true면 허용, false면 한도 초과
export function allow(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const arr = (buckets.get(key) ?? []).filter((t) => now - t < windowMs);
  if (arr.length >= max) { buckets.set(key, arr); return false; }
  arr.push(now); buckets.set(key, arr);
  return true;
}
