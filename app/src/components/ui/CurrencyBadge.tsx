import { TOKENS, type TokenKey } from "@/lib/tokens";

export function CurrencyBadge({ k, size = 28 }: { k: TokenKey; size?: number }) {
  const t = TOKENS[k];
  return (
    <span
      className="relative inline-grid shrink-0 place-items-center rounded-full font-semibold text-black"
      style={{
        width: size,
        height: size,
        fontSize: size * (t.glyph.length > 1 ? 0.3 : 0.46),
        background: `radial-gradient(120% 120% at 30% 20%, #ffffff, ${t.hex} 55%, ${t.hex}aa)`,
        boxShadow: `0 0 0 1px rgba(255,255,255,0.15), 0 6px 20px -6px ${t.hex}`,
      }}
      aria-label={t.code}
    >
      {t.glyph}
    </span>
  );
}
