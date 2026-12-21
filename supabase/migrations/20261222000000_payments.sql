-- 토스페이먼츠 결제 연동용 컬럼
-- 주문(orders)에 결제 승인 결과를 보관한다. 결제 승인(success)되면 status='paid', paid_at 기록.
alter table public.orders add column if not exists payment_provider text;      -- 'toss'
alter table public.orders add column if not exists payment_key      text;      -- 토스 paymentKey (승인 결과)
alter table public.orders add column if not exists payment_method    text;      -- 카드/간편결제 등
alter table public.orders add column if not exists payment_raw       jsonb;     -- 승인 응답 원본(감사용)

create index if not exists orders_payment_key_idx on public.orders (payment_key);
