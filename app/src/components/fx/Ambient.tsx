"use client";

import { useEffect } from "react";
import { motion, useScroll, useSpring } from "framer-motion";

/**
 * Site-wide ambient layer:
 *  - an aurora of slow-drifting colour fields behind everything,
 *  - a soft spotlight that follows the cursor across the page,
 *  - per-card spotlight glow (every .glass / .glass-strong reads --mx/--my),
 *  - a scroll progress hairline.
 * Transform/opacity only, one rAF per pointer move, disabled for reduced motion.
 */
export function Ambient() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // Touch devices have no cursor: skip the spotlight entirely.
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    let raf = 0;
    let x = -9999;
    let y = -9999;
    const paint = () => {
      raf = 0;
      const root = document.documentElement;
      root.style.setProperty("--cx", `${x}px`);
      root.style.setProperty("--cy", `${y}px`);
      const cards = document.querySelectorAll<HTMLElement>(".glass, .glass-strong");
      for (const el of cards) {
        const r = el.getBoundingClientRect();
        if (r.bottom < -200 || r.top > window.innerHeight + 200) continue;
        el.style.setProperty("--mx", `${x - r.left}px`);
        el.style.setProperty("--my", `${y - r.top}px`);
      }
    };
    const onMove = (e: PointerEvent) => {
      x = e.clientX;
      y = e.clientY;
      if (!raf) raf = requestAnimationFrame(paint);
    };
    // No scroll listener: measuring and restyling every card on each scroll frame forced repaints.
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onMove);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <>
      <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <div className="aurora aurora-a" />
        <div className="aurora aurora-b" />
        <div className="aurora aurora-c" />
        <div className="absolute inset-0 bg-[radial-gradient(rgba(255,255,255,0.07)_1px,transparent_1px)] [background-size:28px_28px] [mask-image:radial-gradient(80%_60%_at_50%_0%,black,transparent)]" />
        <div className="cursor-spot absolute inset-0" />
      </div>
      <ScrollProgress />
    </>
  );
}

function ScrollProgress() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 140, damping: 30, mass: 0.3 });
  return (
    <motion.div
      aria-hidden
      style={{ scaleX }}
      className="fixed inset-x-0 top-0 z-[70] h-[2px] origin-left bg-gradient-to-r from-teal via-blue to-violet"
    />
  );
}
