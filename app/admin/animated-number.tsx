"use client";
import { useEffect, useRef } from "react";

export default function AnimatedNumber({ value }: { value: number }) {
  const element = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const node = element.current;
    if (!node) return;
    node.textContent = value.toLocaleString();
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let start: number | null = null;
    const finish = () => { cancelAnimationFrame(frame); node.textContent = value.toLocaleString(); };
    const tick = (time: number) => {
      start ??= time;
      const progress = Math.min((time - start) / 500, 1);
      node.textContent = Math.round(value * (1 - (1 - progress) ** 3)).toLocaleString();
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      observer.disconnect();
      if (!reduced.matches && value > 0) frame = requestAnimationFrame(tick);
    });
    observer.observe(node);
    reduced.addEventListener("change", finish);
    return () => { cancelAnimationFrame(frame); observer.disconnect(); reduced.removeEventListener("change", finish); };
  }, [value]);
  return <><span className="sr-only">{value.toLocaleString()}</span><span ref={element} aria-hidden="true">{value.toLocaleString()}</span></>;
}
