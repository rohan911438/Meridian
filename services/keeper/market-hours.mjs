/** FX markets trade 24/5: closed from Friday 22:00 UTC to Sunday 22:00 UTC. */
export function fxMarketOpen(d = new Date()) {
  const day = d.getUTCDay(); // 0 Sun … 6 Sat
  const h = d.getUTCHours() + d.getUTCMinutes() / 60;
  if (day === 6) return false;
  if (day === 5 && h >= 22) return false;
  if (day === 0 && h < 22) return false;
  return true;
}
