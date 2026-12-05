"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

/** Progressive enhancement: content is readable before JS and when motion is disabled. */
export default function UIMotion() {
  const pathname = usePathname();
  useEffect(() => {
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const fine = matchMedia("(hover: hover) and (pointer: fine)");
    const seen = new WeakSet<Element>();
    const animations = new Set<Animation>();
    const cards = ".product, .content-grid > article, .metrics > article";
    const reveals = ".section-head, .content-grid > article, .product, .capabilities li, .detail-copy, .metrics > article";
    let frame = 0;
    let active: HTMLElement | null = null;
    const clearSpot = () => {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      active?.removeAttribute("data-spotlight");
      active = null;
    };
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        observer.unobserve(entry.target);
        if (reduced.matches) return;
        const siblings = Array.from(entry.target.parentElement?.children || []);
        const delay = Math.min(siblings.indexOf(entry.target) % 3, 2) * 55;
        const animation = entry.target.animate([
          { opacity: 0.35, transform: "translateY(16px)" },
          { opacity: 1, transform: "translateY(0)" },
        ], { duration: 420, delay, easing: "cubic-bezier(.16,1,.3,1)" });
        animations.add(animation);
        animation.onfinish = () => animations.delete(animation);
      });
    }, { threshold: 0.08 });
    const register = (root: ParentNode) => {
      root.querySelectorAll(reveals).forEach(element => {
        if (seen.has(element)) return;
        seen.add(element);
        // Do not animate already visible content or delay the primary heading/LCP.
        if (element.getBoundingClientRect().top >= innerHeight) observer.observe(element);
      });
    };
    register(document);
    const mutations = new MutationObserver(records => {
      records.forEach(record => record.addedNodes.forEach(node => {
        if (node instanceof HTMLElement) register(node.parentElement || node);
      }));
    });
    mutations.observe(document.body, { childList: true, subtree: true });
    const move = (event: PointerEvent) => {
      if (reduced.matches || !fine.matches || event.pointerType !== "mouse") return;
      const card = event.target instanceof Element ? event.target.closest<HTMLElement>(cards) : null;
      if (card !== active) { clearSpot(); active = card; }
      if (!card || frame) return;
      frame = requestAnimationFrame(() => {
        const rect = card.getBoundingClientRect();
        card.style.setProperty("--spot-x", `${event.clientX - rect.left}px`);
        card.style.setProperty("--spot-y", `${event.clientY - rect.top}px`);
        card.setAttribute("data-spotlight", "true");
        frame = 0;
      });
    };
    const preferences = () => {
      clearSpot();
      if (reduced.matches) { animations.forEach(animation => animation.cancel()); animations.clear(); }
    };
    document.addEventListener("pointermove", move, { passive: true });
    document.documentElement.addEventListener("pointerleave", clearSpot);
    window.addEventListener("blur", clearSpot);
    reduced.addEventListener("change", preferences);
    fine.addEventListener("change", preferences);
    return () => {
      clearSpot(); observer.disconnect(); mutations.disconnect();
      animations.forEach(animation => animation.cancel());
      document.removeEventListener("pointermove", move);
      document.documentElement.removeEventListener("pointerleave", clearSpot);
      window.removeEventListener("blur", clearSpot);
      reduced.removeEventListener("change", preferences);
      fine.removeEventListener("change", preferences);
    };
  }, [pathname]);
  return null;
}
