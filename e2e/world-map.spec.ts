import { expect, test, type Page } from '@playwright/test';

/**
 * Éditeur de carte du studio : déplacer un personnage, ajouter une lumière, créer un objet
 * interactif en cliquant sur la carte, puis l'utiliser dans le jeu (style LPC).
 */
const SHOTS = 'test-results/screens';
const STUDIO = 'http://localhost:5184';
const API = 'http://localhost:3101/api/packs/academie-elementa';

type Api = {
  player: () => { x: number; y: number } | null;
  teleport: (x: number, y: number, facing?: string) => void;
  npc: (id: string) => { x: number; y: number } | null;
  interactables: () => { id: string; x: number; y: number; bottom: number }[];
  nearInteractable: () => string | null;
  art: { scale: number };
};
const game = <T>(page: Page, fn: (a: Api) => T) => page.evaluate(`(${fn.toString()})(window.__ELEMENTA__)`) as Promise<T>;

/** Point (coordonnées de carte) → position à l'écran dans le canvas SVG du studio (défile si besoin). */
async function screenOf(page: Page, x: number, y: number) {
  const canvas = page.getByTestId('map-canvas');
  const vb = await canvas.evaluate((el) => ({ width: (el as SVGSVGElement).viewBox.baseVal.width, height: (el as SVGSVGElement).viewBox.baseVal.height }));
  await page.getByTestId('map-scroll').evaluate((el, [px, py, w, h]) => {
    const svg = el.querySelector('svg')!;
    el.scrollTo({ left: (px! / w!) * svg.clientWidth - el.clientWidth / 2, top: (py! / h!) * svg.clientHeight - el.clientHeight / 2 });
    el.scrollIntoView({ block: 'nearest' });
  }, [x, y, vb.width, vb.height]);
  const box = (await canvas.boundingBox())!;
  return { x: box.x + (x / vb.width) * box.width, y: box.y + (y / vb.height) * box.height };
}

test('studio : éditeur de carte (placement, lumière, objet interactif) puis jeu', async ({ page, request }) => {
  test.setTimeout(180_000);
  // La carte classique et la réserve se dessinent aussi (tilesets d'une seule planche ou collection).
  await page.goto(`${STUDIO}/#/map/academie/classic`);
  await expect(page.getByTestId('obj-spawn-npc-leo')).toBeVisible();
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${SHOTS}/25-studio-carte-classique.png` });
  await page.goto(`${STUDIO}/#/map/reserve/lpc`);
  await expect(page.getByTestId('obj-interaction-console-ventilation')).toBeVisible();

  await page.goto(`${STUDIO}/#/map/academie/lpc`);
  await expect(page.getByTestId('obj-spawn-npc-leo')).toBeVisible();
  await page.waitForTimeout(800); // rendu de la carte

  // ── Déplacer Léo de 3 tuiles vers la droite.
  const before = (await (await request.get(`${API}/maps/academie/lpc`)).json()).objects.find((o: { name: string }) => o.name === 'npc-leo');
  const from = await screenOf(page, before.x, before.y);
  const box = (await page.getByTestId('map-canvas').boundingBox())!;
  const to = { x: from.x + (96 / 1280) * box.width, y: from.y };
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move((from.x + to.x) / 2, from.y, { steps: 4 });
  await page.mouse.move(to.x, to.y, { steps: 4 });
  await page.mouse.up();
  await expect(page.getByTestId('map-selection')).toContainText('Léo');

  // ── Ajouter une lumière dans la bibliothèque.
  await page.getByTestId('tool-light').click();
  const lamp = await screenOf(page, 200, 250);
  await page.mouse.click(lamp.x, lamp.y);
  await page.getByTestId('light-radius').fill('120');
  await expect(page.getByTestId('save-map')).toContainText('(2)');
  await page.screenshot({ path: `${SHOTS}/22-studio-carte-placement.png` });
  await page.getByTestId('save-map').click();
  await expect(page.getByTestId('map-saved')).toContainText('2 modifications');
  const after = (await (await request.get(`${API}/maps/academie/lpc`)).json()).objects;
  expect(after.find((o: { name: string }) => o.name === 'npc-leo').x).toBeCloseTo(before.x + 96, 0);
  expect(after.find((o: { name: string; role: string }) => o.role === 'light' && o.name === 'lumiere')).toMatchObject({ x: 200, y: 248, props: { radius: 120 } });

  // ── Créer une affiche en cliquant devant le départ de l'élève.
  const start = after.find((o: { name: string }) => o.name === 'player-start');
  await page.getByTestId('tool-object').click();
  const spot = await screenOf(page, start.x + 64, start.y - 16);
  await page.mouse.click(spot.x, spot.y);
  await expect(page.getByTestId('interactable-form')).toBeVisible();
  await page.getByRole('combobox', { name: 'Type' }).click();
  await page.getByRole('option', { name: 'Panneau / affiche' }).click();
  await page.getByTestId('it-label').fill('Lire la fiche');
  await page.getByTestId('it-text').fill('Au laboratoire : blouse, lunettes, cheveux attachés.');
  await page.getByRole('combobox', { name: 'Visuel sur la carte (facultatif)' }).click();
  await page.getByRole('option', { name: 'Pile de copies' }).click();
  await expect(page.getByRole('listbox')).toBeHidden();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/23-studio-carte-objet.png` });
  await page.getByTestId('save-interactable').click();
  await expect(page.getByTestId('map-saved')).toContainText('Objet créé');
  await expect(page.getByTestId('obj-interaction-lire-la-fiche')).toBeVisible();
  // L'objet existe aussi sur la carte classique (rectangle posé automatiquement).
  const classic = (await (await request.get(`${API}/maps/academie/classic`)).json()).objects;
  expect(classic.some((o: { name: string }) => o.name === 'lire-la-fiche')).toBe(true);

  // Retirer un point utilisé par un personnage est refusé avec une explication.
  await page.getByTestId('obj-spawn-npc-kelvin').locator('circle').click();
  await page.getByTestId('map-remove').click();
  await page.getByTestId('save-map').click();
  await expect(page.getByTestId('map-issues')).toContainText('npc-kelvin');

  // ── En jeu (LPC) : l'affiche se lit avec E.
  await page.goto('/?art=lpc');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.getByTestId('menu-new').click();
  await page.getByTestId('player-name').fill('Sacha');
  await page.getByTestId('start-game').click();
  await page.waitForFunction(() => (window as unknown as { __ELEMENTA__?: Api }).__ELEMENTA__?.player());
  const sign = (await game(page, (a) => a.interactables().find((i) => i.id === 'lire-la-fiche')))!;
  expect(sign).toBeTruthy();
  await page.evaluate(([x, y]) => (window as unknown as { __ELEMENTA__: Api }).__ELEMENTA__.teleport(x!, y!, 'up'), [sign.x, sign.bottom + 44]);
  await expect.poll(() => game(page, (a) => a.nearInteractable())).toBe('lire-la-fiche');
  await expect(page.getByTestId('hud-prompt')).toContainText('Lire la fiche');
  await page.keyboard.press('e');
  await expect(page.getByTestId('dialog')).toContainText('blouse, lunettes');
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${SHOTS}/24-jeu-objet-cree-dans-le-studio.png` });
});
