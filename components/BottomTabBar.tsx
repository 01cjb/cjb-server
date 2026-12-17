"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { IconCart, IconGrid, IconHome, IconUser } from "./Icons";
import { useStore } from "./Store";
import { MINI_FACE } from "@/lib/shop/mini-face";

// 모바일 / 앱(웹뷰) 하단 탭바 — 검색은 상단, 찜은 마이로 이동. 가운데는 쇼핑 도우미 '미니'
const tabs = [
  { href: "/", label: "홈", Icon: IconHome },
  { href: "/categories", label: "카테고리", Icon: IconGrid },
  { href: "/cart", label: "장바구니", Icon: IconCart },
  { href: "/mypage", label: "마이", Icon: IconUser },
];

export default function BottomTabBar() {
  const path = usePathname();
  const { cart } = useStore();
  const count = cart.reduce((a, l) => a + l.qty, 0);
  const openMini = () => window.dispatchEvent(new Event("bw:open-mini"));
  return (
    <nav className="@3xl:hidden fixed bottom-0 inset-x-0 mx-auto max-w-[480px] z-40 bg-white border-t border-neutral-200 safe-bottom">
      <ul className="grid grid-cols-5">
        {tabs.slice(0, 2).map(({ href, label, Icon }) => <Tab key={href} href={href} label={label} Icon={Icon} path={path} />)}
        <li>
          <button onClick={openMini} aria-label="쇼핑 도우미 미니 열기" className="flex w-full flex-col items-center gap-0.5 pb-1 text-[11px] font-semibold text-brand-600">
            <span className="-mt-2 grid size-12 place-items-center overflow-hidden rounded-full bg-white shadow-sm ring-[3px] ring-brand-700"><img src={MINI_FACE} alt="" width={52} height={52} className="size-[52px] translate-x-[1px] -translate-y-[2px] object-contain" /></span>미니
          </button>
        </li>
        {tabs.slice(2).map(({ href, label, Icon }) => <Tab key={href} href={href} label={label} Icon={Icon} path={path} badge={href === "/cart" ? count : 0} />)}
      </ul>
    </nav>
  );
}

function Tab({ href, label, Icon, path, badge = 0 }: { href: string; label: string; Icon: (p: { className?: string }) => React.ReactNode; path: string; badge?: number }) {
  const active = href === "/" ? path === "/" : path.startsWith(href);
  return (
    <li>
      <Link href={href} className={`relative flex flex-col items-center gap-0.5 py-2 text-[11px] ${active ? "text-brand-600 font-semibold" : "text-neutral-500"}`}>
        <Icon className="size-6" />{label}
        {badge > 0 && <span className="absolute top-1 right-[calc(50%-18px)] min-w-4 h-4 px-1 rounded-full bg-gold text-plum font-bold text-[10px] grid place-items-center">{badge}</span>}
      </Link>
    </li>
  );
}
