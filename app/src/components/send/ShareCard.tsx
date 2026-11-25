"use client";

import { useCallback } from "react";

/** Renders a shareable "I sent money on Base" card to a PNG, with no external libs. */
export function useShareCard() {
  return useCallback(
    (o: { amountIn: string; codeIn: string; amountOut: string; codeOut: string; fee: string; saved: string; hash: string }) => {
      const W = 1200,
        H = 630;
      const c = document.createElement("canvas");
      c.width = W;
      c.height = H;
      const x = c.getContext("2d")!;
      const bg = x.createLinearGradient(0, 0, W, H);
      bg.addColorStop(0, "#05060A");
      bg.addColorStop(1, "#0b1324");
      x.fillStyle = bg;
      x.fillRect(0, 0, W, H);
      const glow = x.createRadialGradient(W * 0.8, H * 0.2, 10, W * 0.8, H * 0.2, 520);
      glow.addColorStop(0, "rgba(94,234,212,0.28)");
      glow.addColorStop(1, "rgba(94,234,212,0)");
      x.fillStyle = glow;
      x.fillRect(0, 0, W, H);
      // meridian lines
      x.strokeStyle = "rgba(255,255,255,0.06)";
      for (let i = 0; i < 9; i++) {
        x.beginPath();
        x.ellipse(W * 0.82, H * 0.5, 40 + i * 32, 300, 0, 0, Math.PI * 2);
        x.stroke();
      }
      const grad = x.createLinearGradient(80, 0, 900, 0);
      grad.addColorStop(0, "#5EEAD4");
      grad.addColorStop(0.5, "#60A5FA");
      grad.addColorStop(1, "#A78BFA");
      x.fillStyle = "rgba(255,255,255,0.55)";
      x.font = "500 26px system-ui, sans-serif";
      x.fillText("MERIDIAN · THE FX DESK OF BASE", 80, 100);
      x.fillStyle = "#fff";
      x.font = "700 76px system-ui, sans-serif";
      x.fillText(`I sent ${o.amountIn} ${o.codeIn}`, 80, 230);
      x.fillStyle = grad;
      x.fillText(`→ ${o.amountOut} ${o.codeOut}`, 80, 320);
      x.fillStyle = "rgba(255,255,255,0.75)";
      x.font = "400 34px system-ui, sans-serif";
      x.fillText(`for ${o.fee}, in seconds, on Base.`, 80, 400);
      x.fillStyle = "#5EEAD4";
      x.font = "600 34px system-ui, sans-serif";
      x.fillText(`Saved ≈ ${o.saved} vs a bank`, 80, 470);
      x.fillStyle = "rgba(255,255,255,0.35)";
      x.font = "400 22px ui-monospace, monospace";
      x.fillText(`tx ${o.hash.slice(0, 18)}…  ·  Base Sepolia testnet`, 80, 560);
      const a = document.createElement("a");
      a.download = "meridian-transfer.png";
      a.href = c.toDataURL("image/png");
      a.click();
    },
    [],
  );
}
