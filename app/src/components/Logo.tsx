export function LogoMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden>
      <defs>
        <linearGradient id="lm" x1="0" y1="0" x2="32" y2="32">
          <stop stopColor="#5EEAD4" />
          <stop offset="0.5" stopColor="#60A5FA" />
          <stop offset="1" stopColor="#A78BFA" />
        </linearGradient>
      </defs>
      <circle cx="16" cy="16" r="14.5" stroke="url(#lm)" strokeWidth="1.5" />
      <ellipse cx="16" cy="16" rx="6" ry="14.5" stroke="url(#lm)" strokeWidth="1.2" opacity="0.85" />
      <path d="M16 1.5v29" stroke="url(#lm)" strokeWidth="1.5" />
      <path d="M2.5 16h27" stroke="white" strokeOpacity="0.25" strokeWidth="1" />
      <circle cx="16" cy="16" r="2.2" fill="#5EEAD4" />
    </svg>
  );
}

export function Logo() {
  return (
    <span className="flex items-center gap-2.5">
      <LogoMark />
      <span className="text-[17px] font-semibold tracking-tight">Meridian</span>
    </span>
  );
}
