import "server-only";
import { createServiceClient } from "@/lib/auth";
import { workLive } from "./auth";

// 업무 시스템: VIP 인증(미용사) 요청 — 쇼핑몰 미니에서 들어온 신청을 확인하고 승인·반려한다.
export type VipReq = {
  id: number; user_id: string | null; name: string; bw_id: string; welly: boolean; salon_name: string;
  license_path: string | null; phone: string | null; status: "pending" | "approved" | "rejected";
  memo: string | null; handled_by: string | null; handled_at: string | null; created_at: string;
  license_url?: string | null; // 면허증 사진 1회용 열람 주소(서버에서 생성)
};
export const VIP_STATUS: Record<string, string> = { pending: "대기", approved: "승인", rejected: "반려" };
const BUCKET = "vip-docs";
const db = () => createServiceClient();

export async function listVip(status?: string): Promise<{ list: VipReq[]; counts: Record<string, number> }> {
  const empty = { list: [], counts: { all: 0, pending: 0, approved: 0, rejected: 0 } };
  if (!workLive()) return empty;
  let b = db().from("vip_requests").select("*").order("created_at", { ascending: false });
  if (status && VIP_STATUS[status]) b = b.eq("status", status);
  const [main, all, pending, approved, rejected] = await Promise.all([
    b,
    db().from("vip_requests").select("id", { count: "exact", head: true }),
    db().from("vip_requests").select("id", { count: "exact", head: true }).eq("status", "pending"),
    db().from("vip_requests").select("id", { count: "exact", head: true }).eq("status", "approved"),
    db().from("vip_requests").select("id", { count: "exact", head: true }).eq("status", "rejected"),
  ]);
  const list = (main.data ?? []) as VipReq[];
  // 면허증 사진 열람용 1회용 주소 생성(1시간)
  for (const r of list) {
    if (r.license_path) {
      const { data } = await db().storage.from(BUCKET).createSignedUrl(r.license_path, 3600);
      r.license_url = data?.signedUrl ?? null;
    }
  }
  return { list, counts: { all: all.count ?? 0, pending: pending.count ?? 0, approved: approved.count ?? 0, rejected: rejected.count ?? 0 } };
}

export async function setVipStatus(id: number, status: "approved" | "rejected", opts: { memo?: string; handledBy?: string }): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!workLive()) return { ok: false, error: "지금은 처리할 수 없습니다." };
  const { error } = await db().from("vip_requests").update({
    status, memo: opts.memo ?? null, handled_by: opts.handledBy ?? null, handled_at: new Date().toISOString(),
  }).eq("id", id);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}
