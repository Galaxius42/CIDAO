import { expect, test, type Page } from '@playwright/test';

/**
 * Objets interactifs et changement de carte : porte verrouillée, clé dans l'armoire du laboratoire,
 * passage vers la réserve, interrupteur cliqué à la souris qui permet d'ouvrir une porte bloquante,
 * panneaux, retour au laboratoire et reprise de la sauvegarde sur la bonne carte.
 */
const SHOTS = 'test-results/screens';

type Thing = { id: string; x: number; y: number; bottom: number; right: number; open: boolean; blocking: boolean };
type Api = {
  art: { scale: number; layered: boolean };
  map: () => string;
  player: () => { x: number; y: number } | null;
  teleport: (x: number, y: number, facing?: string) => void;
  interactables: () => Thing[];
  nearInteractable: () => string | null;
  toScreen: (x: number, y: number) => { x: number; y: number };
  state: () => { xp: number; flags: string[]; player: { map: string } } | null;
};
const api = <T>(page: Page, fn: (a: Api) => T) => page.evaluate(`(${fn.toString()})(window.__ELEMENTA__)`) as Promise<T>;
const thing = async (page: Page, id: string) => (await api(page, (a) => a.interactables())).find((t) => t.id === id)!;

/** Se place contre l'objet (dessous par défaut), face à lui. */
async function standBelow(page: Page, id: string, side: 'below' | 'above' | 'right' = 'below') {
  const t = await thing(page, id);
  const s = await api(page, (a) => a.art.scale);
  const top = 2 * t.y - t.bottom;
  const [x, y, facing] = side === 'below' ? [t.x, t.bottom + 12 * s, 'up'] : side === 'above' ? [t.x, top - 6 * s, 'down'] : [t.right + 6 * s, t.y + 6 * s, 'left'];
  await page.evaluate(([px, py, f]) => (window as unknown as { __ELEMENTA__: Api }).__ELEMENTA__.teleport(px as number, py as number, f as string), [x, y, facing] as const);
  await expect.poll(() => api(page, (a) => a.nearInteractable())).toBe(id);
}

async function pressE(page: Page) {
  await expect(async () => {
    await page.keyboard.press('e');
    await expect(page.getByTestId('dialog')).toBeVisible({ timeout: 800 });
  }).toPass({ timeout: 8000 });
}

async function closeDialog(page: Page) {
  for (let i = 0; i < 6 && (await page.getByTestId('dialog').isVisible()); i++) {
    await page.keyboard.press('Space');
    await page.waitForTimeout(120);
  }
  await expect(page.getByTestId('dialog')).toBeHidden();
}

for (const art of ['classic', 'lpc'] as const) {
  test(`portes, interrupteur et réserve de chimie (${art})`, async ({ page }) => {
    test.setTimeout(150_000);
    await page.goto(art === 'lpc' ? '/?art=lpc' : '/');
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await page.getByTestId('menu-new').click();
    await page.getByTestId('player-name').fill('Sacha');
    await page.getByTestId('start-game').click();
    await page.waitForFunction(() => (window as unknown as { __ELEMENTA__?: Api }).__ELEMENTA__?.player());
    await page.waitForTimeout(500);

    // Porte de la réserve fermée à clé.
    await standBelow(page, 'porte-reserve');
    await expect(page.getByTestId('hud-prompt')).toContainText('Entrer dans la réserve');
    await pressE(page);
    await expect(page.getByTestId('dialog')).toContainText('fermée à clé');
    await page.waitForTimeout(2500); // texte affiché en entier
    if (art === 'lpc') await page.screenshot({ path: `${SHOTS}/50-porte-verrouillee.png` });
    await closeDialog(page);
    expect(await api(page, (a) => a.map())).toBe('academie');

    // La clé est dans l'armoire à réactifs.
    await standBelow(page, 'armoire-reactifs');
    await pressE(page);
    await expect(page.getByTestId('dialog')).toContainText('clé');
    await closeDialog(page);
    expect(await api(page, (a) => a.state()!.flags)).toContain('cle-reserve');

    // Passage vers la réserve.
    await standBelow(page, 'porte-reserve');
    await page.keyboard.press('e');
    await expect.poll(() => api(page, (a) => a.map()), { timeout: 8000 }).toBe('reserve');
    await page.waitForFunction(() => (window as unknown as { __ELEMENTA__?: Api }).__ELEMENTA__?.player());
    await page.waitForTimeout(900);
    await page.screenshot({ path: `${SHOTS}/${art === 'lpc' ? '51-reserve' : '54-reserve-classique'}.png` });

    // La porte du stockage bloque le passage et refuse de s'ouvrir sans ventilation.
    const door = await thing(page, 'porte-stockage');
    expect(door.blocking).toBe(true);
    await standBelow(page, 'porte-stockage');
    await page.keyboard.down('ArrowUp');
    await page.waitForTimeout(700);
    await page.keyboard.up('ArrowUp');
    expect((await api(page, (a) => a.player()))!.y).toBeGreaterThanOrEqual(door.bottom);
    await pressE(page);
    await expect(page.getByTestId('dialog')).toContainText('ventilation');
    await closeDialog(page);

    // Interrupteur cliqué à la souris (à portée).
    await standBelow(page, 'console-ventilation', 'right');
    const sw = await thing(page, 'console-ventilation');
    const at = await page.evaluate(([x, y]) => (window as unknown as { __ELEMENTA__: Api }).__ELEMENTA__.toScreen(x!, y!), [sw.x, sw.y]);
    await page.mouse.click(at.x, at.y);
    await expect(page.getByTestId('dialog')).toContainText('La hotte se met en marche');
    await closeDialog(page);

    // Cliquer la porte l'ouvre (animation), puis on traverse.
    await standBelow(page, 'porte-stockage');
    const d = await thing(page, 'porte-stockage');
    const dp = await page.evaluate(([x, y]) => (window as unknown as { __ELEMENTA__: Api }).__ELEMENTA__.toScreen(x!, y!), [d.x, d.y]);
    await page.mouse.click(dp.x, dp.y);
    await expect(page.getByTestId('dialog')).toContainText('zone de stockage');
    await closeDialog(page);
    await expect.poll(async () => (await thing(page, 'porte-stockage')).blocking).toBe(false);
    expect((await thing(page, 'porte-stockage')).open).toBe(true);
    await page.waitForTimeout(400);
    if (art === 'lpc') await page.screenshot({ path: `${SHOTS}/52-porte-ouverte.png` });
    await page.keyboard.down('ArrowUp');
    await page.waitForTimeout(900);
    await page.keyboard.up('ArrowUp');
    expect((await api(page, (a) => a.player()))!.y).toBeLessThan(d.bottom - 16);

    // Panneaux pédagogiques : XP une seule fois.
    const xp0 = (await api(page, (a) => a.state()!.xp))!;
    await standBelow(page, 'flacons');
    await pressE(page);
    await expect(page.getByTestId('dialog')).toContainText('incompatibles');
    await page.waitForTimeout(3500);
    if (art === 'lpc') await page.screenshot({ path: `${SHOTS}/53-panneau.png` });
    await closeDialog(page);
    await standBelow(page, 'fiche-securite', 'above');
    await pressE(page);
    await expect(page.getByTestId('dialog')).toContainText('Pictogrammes');
    await closeDialog(page);
    await pressE(page);
    await closeDialog(page);
    expect((await api(page, (a) => a.state()!.xp))!).toBe(xp0 + 35);

    // Retour au laboratoire, puis reprise de la partie sur la réserve.
    await standBelow(page, 'porte-sortie-reserve');
    await page.keyboard.press('e');
    await expect.poll(() => api(page, (a) => a.map()), { timeout: 8000 }).toBe('academie');
    await page.waitForFunction(() => (window as unknown as { __ELEMENTA__?: Api }).__ELEMENTA__?.player());
    await standBelow(page, 'porte-reserve');
    await page.keyboard.press('e');
    await expect.poll(() => api(page, (a) => a.map()), { timeout: 8000 }).toBe('reserve');
    await page.waitForFunction(() => (window as unknown as { __ELEMENTA__?: Api }).__ELEMENTA__?.player());
    await expect.poll(async () => (await thing(page, 'porte-stockage')).open).toBe(true);
    await page.reload();
    await page.getByTestId('menu-continue').click();
    await expect.poll(() => api(page, (a) => a.map()), { timeout: 8000 }).toBe('reserve');
  });
}
