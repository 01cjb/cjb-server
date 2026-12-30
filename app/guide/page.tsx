import Link from "next/link";
import GuideBlocks from "@/components/GuideBlocks";
import { company } from "@/lib/company";

export const metadata = { title: "이용안내" };

export default function Guide() {
  return (
    <div className="max-w-3xl mx-auto px-4 py-10">
      <h1 className="text-2xl font-bold mb-2">이용안내</h1>
      <p className="text-sm text-neutral-500">배송, 교환/반품, 환불에 관한 안내입니다. 자세한 내용은 <Link href="/terms" className="underline">이용약관</Link>을 함께 확인해 주세요.</p>
      <GuideBlocks />
      <div className="mt-8 rounded-xl border border-neutral-200 bg-neutral-50 p-4 text-sm text-neutral-600">
        <p className="font-medium text-neutral-800">고객센터 {company.tel}</p>
        <p>{company.hours}</p>
      </div>
    </div>
  );
}
