"use client";
import { useEffect } from "react";

// 상품 목록(검색/카테고리 등)에서 상품을 보고 뒤로가기로 돌아왔을 때
// 보고 있던 스크롤 위치로 되돌려준다. (같은 주소로 다시 왔을 때만 동작)
// 단, 사용자가 직접 스크롤(휠/터치/키보드)을 시작하면 즉시 복원을 멈춰서
// "내리려는데 자꾸 위로 튕기는" 문제가 생기지 않도록 한다.
export default function ScrollRestore() {
  useEffect(() => {
    const key = "scrollpos:" + window.location.pathname + window.location.search;
    const saved = sessionStorage.getItem(key);
    const y = saved ? parseInt(saved, 10) : 0;
    if (!y) return;

    let frames = 0;
    const maxFrames = 90; // 약 1.5초(60fps 기준)
    let raf = 0;
    let cancelled = false;

    const stop = () => {
      if (cancelled) return;
      cancelled = true;
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener("wheel", stop);
      window.removeEventListener("touchstart", stop);
      window.removeEventListener("pointerdown", stop);
      window.removeEventListener("keydown", stop);
    };

    // 사용자가 실제로 스크롤을 조작하기 시작하면 더 이상 강제로 위치를 맞추지 않는다.
    window.addEventListener("wheel", stop, { passive: true });
    window.addEventListener("touchstart", stop, { passive: true });
    window.addEventListener("pointerdown", stop, { passive: true });
    window.addEventListener("keydown", stop);

    // Next.js 라우터가 네비게이션 직후 스크롤을 맨 위로 리셋하는 타이밍과
    // 겹칠 수 있어, 사용자가 개입하기 전까지 짧게 반복해서 위치를 다시 맞춰준다.
    const tick = () => {
      if (cancelled) return;
      if (Math.abs(window.scrollY - y) > 2) window.scrollTo(0, y);
      frames++;
      if (frames < maxFrames) raf = requestAnimationFrame(tick);
      else stop();
    };
    raf = requestAnimationFrame(tick);
    return () => stop();
  }, []);

  useEffect(() => {
    const key = "scrollpos:" + window.location.pathname + window.location.search;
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
