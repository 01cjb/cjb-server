-- 상품 옵션 (예: 사이즈) — { "name": "사이즈", "values": ["6.5인치", "7인치"] }
-- 없으면 null(옵션 없는 상품). 주문에는 order_items.product_name 뒤에 [사이즈: 7인치] 로 저장되므로 주문 테이블 변경 없음.
alter table public.products add column if not exists options jsonb;
