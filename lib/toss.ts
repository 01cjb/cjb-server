import "server-only";

// 토스페이먼츠 서버 연동 (시크릿 키는 서버에서만 사용 — 절대 클라이언트/NEXT_PUBLIC로 노출 금지)
export const TOSS_SECRET_KEY = process.env.TOSS_SECRET_KEY ?? "";
export const tossEnabled = () => !!TOSS_SECRET_KEY;

const CONFIRM_URL = "https://api.tosspayments.com/v1/payments/confirm";

export type TossConfirmResult =
  | { ok: true; status: number; data: Record<string, unknown> }
  | { ok: false; status: number; data: Record<string, unknown> };

/**
 * 결제 승인 API 호출.
 * Authorization: Basic base64("{시크릿키}:")  — 시크릿키 뒤에 콜론, 비밀번호는 빈 값.
 * body: { paymentKey, orderId, amount }
 */
export async function confirmTossPayment(input: {
  paymentKey: string;
  orderId: string;
  amount: number;
}): Promise<TossConfirmResult> {
  const auth = Buffer.from(`${TOSS_SECRET_KEY}:`).toString("base64");
  const res = await fetch(CONFIRM_URL, {
    method: "POST",
    headers: {
      Authorization: `Basic ${auth}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(input),
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { ok: res.ok, status: res.status, data } as TossConfirmResult;
}
