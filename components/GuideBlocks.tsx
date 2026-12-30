import { company } from "@/lib/company";
import { defectGuide, refundGuide, returnGuide, shippingGuide } from "@/lib/shop/guide";

const H = ({ children }: { children: React.ReactNode }) => <h3 className="mt-6 mb-2 font-semibold text-neutral-900">{children}</h3>;
const Ul = ({ items }: { items: string[] }) => <ul className="list-disc pl-5 space-y-1 text-neutral-700">{items.map((t) => <li key={t}>{t}</li>)}</ul>;

// 배송 안내 + 교환/반품 안내 + 환불 안내 (이용안내 페이지, 상품 페이지 공용)
export default function GuideBlocks() {
  return (
    <div className="text-sm leading-7">
      <H>배송 안내</H>
      <dl className="grid grid-cols-[88px_1fr] gap-y-1 text-neutral-700">
        {shippingGuide.rows.map(([k, v]) => (<div key={k} className="contents"><dt className="text-neutral-500">{k}</dt><dd>{v}</dd></div>))}
      </dl>
      <div className="mt-2"><Ul items={shippingGuide.notes} /></div>

      <H>교환/반품 안내</H>
      <p className="font-medium text-neutral-800">교환 및 반품이 가능한 경우</p>
      <Ul items={returnGuide.possible} />
      <p className="mt-3 font-medium text-neutral-800">교환 및 반품이 불가능한 경우</p>
      <Ul items={returnGuide.impossible} />

      <H>환불 안내</H>
      <Ul items={refundGuide} />

      <H>불량 · A/S</H>
      <p className="text-neutral-700">{defectGuide} (고객센터 {company.tel})</p>
    </div>
  );
}
