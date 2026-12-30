import { company } from "@/lib/company";

export const metadata = { title: "회사소개" };

export default function Company() {
  const rows: [string, string][] = [
    ["법인명(상호)", company.name],
    ["대표자", company.ceo],
    ["사업자등록번호", company.bizNo],
    ["통신판매업 신고", company.mailOrderNo],
    ["주소", company.address],
    ["전화", company.tel],
    ["팩스", company.fax],
    ["이메일", company.email],
    ["고객센터 운영시간", company.hours],
  ];
  return (
    <div className="max-w-3xl mx-auto px-4 py-10 text-sm leading-7">
      <h1 className="text-2xl font-bold mb-6">회사소개</h1>
      <p className="text-neutral-700 mb-6">{company.mall}은 {company.name}가 운영하는 미용인을 위한 복지몰입니다.</p>
      <dl className="grid grid-cols-[128px_1fr] gap-y-2">
        {rows.map(([k, v]) => (<div key={k} className="contents"><dt className="text-neutral-500">{k}</dt><dd className="text-neutral-800">{v}</dd></div>))}
      </dl>
    </div>
  );
}
