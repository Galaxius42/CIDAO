import { devices, expect, test, type Locator, type Page } from '@playwright/test';

/**
 * Jeu sur téléphone : uniquement au toucher (joystick, bouton d'action, taps).
 * Chromium émule l'iPhone (viewport, tactile) ; `defaultBrowserType` est retiré car la suite tourne sous Chromium.
 */
const SHOTS = 'test-results/screens';
const { defaultBrowserType: _ignored, ...iphoneLandscape } = devices['iPhone 13 landscape'];
const { defaultBrowserType: _ignored2, ...iphonePortrait } = devices['iPhone 13'];

type Api = {
  player: () => { x: number; y: number; facing: string } | null;
  npc: (id: string) => { x: number; y: number } | null;
  teleport: (x: number, y: number, facing?: string) => void;
  nearNpc: () => string | null;
  state: () => { xp: number } | null;
};
const api = <T>(page: Page, fn: (a: Api) => T) => page.evaluate(`(${fn.toString()})(window.__ELEMENTA__)`) as Promise<T>;

/** L'élément est entièrement visible dans l'écran du téléphone. */
async function expectInViewport(page: Page, el: Locator) {
  const box = (await el.boundingBox())!;
  const vp = page.viewportSize()!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(vp.width + 1);
  expect(box.y + box.height).toBeLessThanOrEqual(vp.height + 1);
}

async function newGame(page: Page) {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.getByTestId('menu-new').tap();
  await expectInViewport(page, page.getByTestId('start-game'));
  await page.getByTestId('start-game').tap();
  await expect(page.getByTestId('touch-stick')).toBeVisible();
  await page.waitForFunction(() => (window as unknown as { __ELEMENTA__?: { player: () => unknown } }).__ELEMENTA__?.player());
}

/**
 * Incline le joystick (dx, dy en pixels) pendant au moins `ms` millisecondes, et tant que `until`
 * (facultatif) n'est pas vrai : le rendu logiciel (SwiftShader) peut figer les premières images.
 */
async function stick(page: Page, dx: number, dy: number, ms: number, until?: () => Promise<boolean>) {
  const box = (await page.getByTestId('touch-stick').boundingBox())!;
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx + dx, cy + dy, { steps: 4 });
  await page.waitForTimeout(ms);
  for (let i = 0; until && i < 20 && !(await until()); i++) await page.waitForTimeout(150);
  await page.mouse.up();
}

async function talkTo(page: Page, npcId: string) {
  const npc = (await page.evaluate((id) => (window as unknown as { __ELEMENTA__: Api }).__ELEMENTA__.npc(id), npcId))!;
  await page.evaluate(([x, y]) => (window as unknown as { __ELEMENTA__: Api }).__ELEMENTA__.teleport(x, y, 'up'), [npc.x, npc.y + 18]);
  await expect.poll(() => api(page, (a) => a.nearNpc())).toBe(npcId);
  await expect(page.getByTestId('touch-interact')).toHaveText('Parler');
  await page.getByTestId('touch-interact').tap();
  await expect(page.getByTestId('dialog')).toBeVisible();
}

/** Lit le dialogue au toucher ; à chaque choix, tape celui qui contient `picks[i]`. */
async function readDialogue(page: Page, picks: string[] = []) {
  for (let guard = 0; guard < 60; guard++) {
    const dialog = page.getByTestId('dialog');
    if (!(await dialog.isVisible())) return;
    const choices = page.locator('[data-testid^=dialog-choice-]');
    if (await choices.count()) {
      const pick = picks.shift();
      const target = pick ? choices.filter({ hasText: pick }).first() : choices.first();
      await expectInViewport(page, target);
      await target.tap();
    } else {
      await dialog.tap({ position: { x: 20, y: 20 } });
    }
    await page.waitForTimeout(120);
  }
  throw new Error('Dialogue sans fin');
}

for (const [label, device] of [
  ['paysage', iphoneLandscape],
  ['portrait', iphonePortrait],
] as const) {
  test.describe(`téléphone (${label})`, () => {
    test.use({ ...device, deviceScaleFactor: 1 });

    test('se déplacer au joystick, parler et construire un atome au toucher', async ({ page }) => {
      await newGame(page);
      await expect(page.locator('.hud-controls')).toBeHidden();

      // Joystick vers le haut puis vers la gauche
      const start = (await api(page, (a) => a.player()))!;
      await stick(page, 0, -50, 900, async () => (await api(page, (a) => a.player()))!.y < start.y - 24);
      const up = (await api(page, (a) => a.player()))!;
      expect(up.y).toBeLessThan(start.y - 20);
      expect(up.facing).toBe('up');
      await stick(page, -50, 0, 500);
      const left = (await api(page, (a) => a.player()))!;
      expect(left.x).toBeLessThan(up.x - 10);
      expect(left.facing).toBe('left');
      await page.screenshot({ path: `${SHOTS}/20-mobile-${label}-explore.png` });

      // Quête : Ionis → Léo → Bécher, tout au toucher
      await talkTo(page, 'professeure-ionis');
      await page.screenshot({ path: `${SHOTS}/21-mobile-${label}-dialogue.png` });
      await readDialogue(page, ['prêt']);
      await expect(page.getByTestId('quest-objective')).toContainText('Léo');
      await talkTo(page, 'leo');
      await readDialogue(page, ['neutrons', "autant d'électrons"]);
      await talkTo(page, 'becher');
      await readDialogue(page, ['Lancer']);

      // Banc atomique : hélium avec les boutons
      const panel = page.getByTestId('atom-panel');
      await expect(panel).toBeVisible();
      await expect(page.getByTestId('atom-target')).toHaveText('Hélium');
      for (const kind of ['protons', 'neutrons', 'electrons'] as const) {
        const btn = page.getByTestId(`add-${kind}`);
        await btn.scrollIntoViewIfNeeded();
        await expectInViewport(page, btn);
        await btn.tap();
        await btn.tap();
      }
      await expect(page.getByTestId('atom-analysis')).toContainText('Hélium');
      const validate = page.getByTestId('atom-validate');
      await validate.scrollIntoViewIfNeeded();
      await page.screenshot({ path: `${SHOTS}/22-mobile-${label}-atome.png` });
      await validate.tap();
      await expect(page.getByTestId('atom-feedback')).toContainText('Atome conforme');
      expect((await api(page, (a) => a.state()))!.xp).toBe(50);

      // Menu pause au toucher
      await page.getByRole('button', { name: 'Quitter le banc atomique' }).tap();
      await expect(panel).toBeHidden();
      await page.getByTestId('touch-menu').tap();
      await expect(page.getByTestId('pause-menu')).toBeVisible();
      await expectInViewport(page, page.getByTestId('pause-save'));
    });

    test('balance des réactions au toucher', async ({ page }) => {
      // Partie où la quête « Rien ne se perd » vient d'être confiée
      await page.goto('/');
      await page.evaluate(() => {
        localStorage.clear();
        localStorage.setItem(
          'elementa:save:demo',
          JSON.stringify({
            schemaVersion: 1, packId: 'academie-elementa', packVersion: '1.1.0', savedAt: new Date().toISOString(), playTimeSec: 600,
            player: { name: 'Noé', map: 'academie', x: 352, y: 400, facing: 'up' },
            xp: 350, flags: ['becher-rencontre'], badges: ['atomiste-debutant'],
            quests: {
              'eveil-atome': { status: 'completed', completedObjectives: ['reviser-bibliotheque', 'rejoindre-labo', 'construire-atomes', 'rapport-ionis'] },
              'equilibre-reactions': { status: 'active', completedObjectives: [] },
            },
            minigames: {},
          }),
        );
      });
      await page.reload();
      await page.getByTestId('menu-continue').tap();
      await page.waitForFunction(() => (window as unknown as { __ELEMENTA__?: { player: () => unknown } }).__ELEMENTA__?.player());
      await talkTo(page, 'becher');
      await readDialogue(page, ['Lancer la balance']);
      await expect(page.getByTestId('reaction-panel')).toBeVisible();
      const tapIn = async (id: string) => {
        const el = page.getByTestId(id);
        await el.scrollIntoViewIfNeeded();
        await expectInViewport(page, el);
        await el.tap();
      };
      await tapIn('reaction-validate');
      await tapIn('reaction-next');
      await expect(page.getByTestId('reaction-target')).toHaveText("Formation de l'eau");
      await tapIn('add-coef-0');
      await tapIn('add-coef-2');
      await expect(page.getByTestId('count-H')).toHaveClass(/equal/);
      await page.waitForTimeout(1200);
      await page.screenshot({ path: `${SHOTS}/23-mobile-${label}-balance.png` });
      await tapIn('reaction-validate');
      await expect(page.getByTestId('reaction-feedback')).toContainText('Équation équilibrée');
    });
  });
}
