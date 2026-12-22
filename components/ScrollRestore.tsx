"use client";
import { useEffect } from "react";

// 상품 목록(검색/카테고리 등)에서 상품을 보고 뒤로가기로 돌아왔을 때
// 보고 있던 스크롤 위치로 되돌려준다. (같은 주소로 다시 왔을 때만 동작)
export default function ScrollRestore() {
  useEffect(() => {
    const key = `scrollpos:${window.location.pathname}${window.location.search}`;
    const saved = sessionStorage.getItem(key);
    const y = saved ? parseInt(saved, 10) : 0;
    if (!y) return;
    // Next.js 라우터가 네비게이션 직후 스크롤을 맨 위로 리셋하는 타이밍과
    // 겹칠 수 있어, 일정 시간 동안 반복해서 위치를 다시 맞춰준다.
    let frames = 0;
    const maxFrames = 90; // 약 1.5초(60fps 기준)
    let raf = 0;
    const tick = () => {
      if (Math.abs(window.scrollY - y) > 2) window.scrollTo(0, y);
      frames++;
      if (frames < maxFrames) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  useEffect(() => {
    const key = `scrollpos:${window.location.pathname}${window.location.search}`;
    let raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        // 0으로 리셋되는 건 저장하지 않는다(네비게이션 중 리셋과 구분하기 위함).
        if (window.scrollY > 0) sessionStorage.setItem(key, String(window.scrollY));
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return null;
}
