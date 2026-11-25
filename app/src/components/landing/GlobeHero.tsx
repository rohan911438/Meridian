"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";

const Globe = dynamic(() => import("./Globe"), { ssr: false, loading: () => <GlobeFallback /> });

/** Static fallback: shown while the 3D globe loads, and for reduced-motion users. */
export function GlobeFallback() {
  return (
    <div className="relative h-full w-full">
      <svg viewBox="0 0 400 400" className="absolute inset-0 m-auto h-[78%] w-[78%] opacity-70" aria-hidden>
        <defs>
          <radialGradient id="gf" cx="40%" cy="35%">
            <stop offset="0%" stopColor="#1a2238" />
            <stop offset="100%" stopColor="#05060A" />
          </radialGradient>
          <linearGradient id="gl" x1="0" x2="1">
            <stop stopColor="#5EEAD4" />
            <stop offset="1" stopColor="#A78BFA" />
          </linearGradient>
        </defs>
        <circle cx="200" cy="200" r="180" fill="url(#gf)" stroke="#2a3550" />
        {[30, 60, 90, 120, 150].map((rx) => (
          <ellipse key={rx} cx="200" cy="200" rx={rx} ry="180" fill="none" stroke="#2a3550" />
        ))}
        <line x1="20" y1="200" x2="380" y2="200" stroke="#5EEAD4" strokeOpacity="0.4" />
        <path d="M120 150 Q 170 60 240 170" fill="none" stroke="url(#gl)" strokeWidth="2" />
        <path d="M150 230 Q 230 160 300 220" fill="none" stroke="url(#gl)" strokeWidth="2" />
      </svg>
    </div>
  );
}

export function GlobeHero() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    setReduced(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, []);
  return <div className="h-full w-full">{reduced ? <GlobeFallback /> : <Globe />}</div>;
}
