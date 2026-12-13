/** Message de confirmation qui survit à un changement de page (ex. après une création). */
let pending: string | null = null;
export const flash = (msg: string) => void (pending = msg);
export function takeFlash(): string | null {
  const m = pending;
  pending = null;
  return m;
}
