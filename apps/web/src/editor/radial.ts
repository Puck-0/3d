export const INNER = 36, OUTER = 132;
/** Sector under the finger (0 is at the top, clockwise), or -1 for the cancel zones. */
export function sectorAt(dx: number, dy: number, n: number) {
  const r = Math.hypot(dx, dy);
  if (r < INNER || r > OUTER + 40) return -1;
  const turn = (Math.atan2(dx, -dy) / (2 * Math.PI) + 1 + 0.5 / n) % 1;
  return Math.floor(turn * n) % n;
}
