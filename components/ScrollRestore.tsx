"use client";
import { useEffect } from "react";

// 상품 목록(검색/카테고리 등)에서 상품을 보고 뒤로가기로 돌아왔을 때
// 보고 있던 스크롤 위치로 되돌려준다. (같은 주소로 다시 왔을 때만 동작)
export default function ScrollRestore() {
  useEffect(() => {
    const key = `scrollpos:${window.location.pathname}${window.location.search}`;
    const saved = sessionStorage.getItem(key);
    if (saved) {
      const y = parseInt(saved, 10);
      const restore = () => window.scrollTo(0, y);
      restore();
      const t1 = setTimeout(restore, 80);
      const t2 = setTimeout(restore, 250);
      const t3 = setTimeout(restore, 500);
      return () => { clearTimeout(t1); clearTimeout(t2); clearTimeout(t3); };
    }
  }, []);

  useEffect(() => {
    const key = `scrollpos:${window.location.pathname}${window.location.search}`;
    const onScroll = () => sessionStorage.setItem(key, String(window.scrollY));
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return null;
}
