import { devices, expect, test, type Page } from '@playwright/test';

/**
 * ELEMENTA Art Benchmark : comparaison ancien / nouveau rendu et parcours représentatif avec le
 * pack d'art « lpc » (ressources d'artistes, 32 px). Les captures sont relues et publiées dans
 * docs/images/art-v2/.
 */
const SHOTS = 'docs/images/art-v2';
const { defaultBrowserType: _a, ...iphoneLandscape } = devices['iPhone 13 landscape'];
const { defaultBrowserType: _b, ...iphonePortrait } = devices['iPhone 13'];

type Api = {
  art: { id: string; tileSize: number; scale: number; layered: boolean };
  zoom: () => number;
  player: () => { x: number; y: number; facing: string } | null;
  npc: (id: string) => { x: number; y: number } | null;
  teleport: (x: number, y: number, facing?: string) => void;
  nearNpc: () => string | null;
  zone: () => string | null;
};
const api = <T>(page: Page, fn: (a: Api) => T) => page.evaluate(`(${fn.toString()})(window.__ELEMENTA__)`) as Promise<T>;

/** Sauvegarde de démonstration (quêtes 1 et 2 terminées) : donne accès aux ateliers de Bécher. */
const ATELIERS_SAVE = {
  schemaVersion: 1, packId: 'academie-elementa', packVersion: '1.3.0', savedAt: '2026-01-01T00:00:00.000Z', playTimeSec: 1200,
  player: { name: 'Sacha', map: 'academie', x: 352, y: 400, facing: 'up' },
  xp: 700, flags: ['becher-rencontre'], badges: ['atomiste-debutant', 'lavoisier-en-herbe'],
  quests: {
    'eveil-atome': { status: 'completed', completedObjectives: ['reviser-bibliotheque', 'rejoindre-labo', 'construire-atomes', 'rapport-ionis'] },
    'equilibre-reactions': { status: 'completed', completedObjectives: ['equilibrer-equations', 'rapport-lavoisier'] },
  },
  minigames: {},
};

/** Ouvre le jeu avec un pack d'art et un profil de qualité, nouvelle partie ou sauvegarde. */
async function start(page: Page, artPack: string, quality: 'economy' | 'standard' | 'high', save?: object) {
  await page.goto(`/?art=${artPack}`);
  await page.evaluate(
    ([q, s]) => {
      localStorage.clear();
      localStorage.setItem('elementa:settings', JSON.stringify({ quality: q, effects: q !== 'economy', reducedMotion: false }));
      if (s) localStorage.setItem('elementa:save:demo', s);
    },
    [quality, save ? JSON.stringify(save) : ''] as const,
  );
  await page.reload();
  if (save) await page.getByTestId('menu-continue').click();
  else {
    await page.getByTestId('menu-new').click();
    await page.getByTestId('player-name').fill('Camille');
    await page.getByTestId('start-game').click();
  }
  await page.waitForFunction(() => (window as unknown as { __ELEMENTA__?: { player: () => unknown } }).__ELEMENTA__?.player());
}

/** Se place sous un PNJ (distance proportionnelle à la taille des tuiles) et ouvre le dialogue. */
async function talkTo(page: Page, npcId: string) {
  const { npc, scale } = await page.evaluate((id) => {
    const a = (window as unknown as { __ELEMENTA__: Api }).__ELEMENTA__;
    return { npc: a.npc(id)!, scale: a.art.scale };
  }, npcId);
  await page.evaluate(([x, y]) => (window as unknown as { __ELEMENTA__: Api }).__ELEMENTA__.teleport(x, y, 'up'), [npc.x, npc.y + 18 * scale]);
  await expect.poll(() => api(page, (a) => a.nearNpc())).toBe(npcId);
  await expect(async () => {
    await page.keyboard.press('e');
    await expect(page.getByTestId('dialog')).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 10000 });
}

async function readDialogue(page: Page, picks: string[] = []) {
  for (let guard = 0; guard < 40; guard++) {
    if (!(await page.getByTestId('dialog').isVisible())) return;
    const choices = page.locator('[data-testid^=dialog-choice-]');
    await page.keyboard.press('Space');
    await page.waitForTimeout(60);
    if (await choices.count()) {
      const pick = picks.shift();
      await (pick ? choices.filter({ hasText: pick }).first() : choices.first()).click();
    } else if (await page.getByTestId('dialog').isVisible()) {
      await page.keyboard.press('Space');
    }
    await page.waitForTimeout(80);
  }
  throw new Error('Dialogue sans fin');
}

/** Attend que le toast d'accueil et le titre de zone soient partis, pour des captures lisibles. */
const settle = (page: Page, ms = 1500) => page.waitForTimeout(ms);

test.describe('Art Benchmark', () => {
  test('ancien rendu (pack classic) : carte et personnages historiques', async ({ page }) => {
    await start(page, 'classic', 'standard');
    expect(await api(page, (a) => a.art)).toMatchObject({ id: 'classic', tileSize: 16, layered: false });
    await expect(page.locator('html')).toHaveAttribute('data-ui', 'classic');
    await settle(page, 2500);
    await page.screenshot({ path: `${SHOTS}/01-ancien-rendu.png` });
  });

  test('nouveau rendu sans effets puis avec effets', async ({ page }) => {
    await start(page, 'lpc', 'economy');
    expect(await api(page, (a) => a.art)).toMatchObject({ id: 'lpc', tileSize: 32, scale: 2, layered: true });
    await expect(page.locator('html')).toHaveAttribute('data-ui', 'v2');
    expect(await api(page, (a) => a.zoom())).toBe(2);
    await settle(page, 2500);
    await page.screenshot({ path: `${SHOTS}/02-nouveau-sans-effets.png` });

    await start(page, 'lpc', 'high');
    await settle(page, 2500);
    await page.screenshot({ path: `${SHOTS}/03-nouveau-avec-effets.png` });
  });

  test('déplacement, collisions du mobilier et changement de pièce', async ({ page }) => {
    await start(page, 'lpc', 'standard');
    const before = (await api(page, (a) => a.player()))!;
    // Monte vers le grand hall : la position change et la zone devient « grand-hall ».
    await page.keyboard.down('z');
    await expect.poll(() => api(page, (a) => a.zone()), { timeout: 20000 }).toBe('grand-hall');
    await page.keyboard.up('z');
    const after = (await api(page, (a) => a.player()))!;
    expect(after.y).toBeLessThan(before.y);
    // Un mur bloque : depuis le haut du hall, marcher vers le haut ne traverse pas la façade.
    await page.evaluate(() => (window as unknown as { __ELEMENTA__: Api }).__ELEMENTA__.teleport(19.5 * 32, 6.5 * 32, 'up'));
    await page.keyboard.down('z');
    await page.waitForTimeout(1500);
    await page.keyboard.up('z');
    expect((await api(page, (a) => a.player()))!.y).toBeGreaterThan(5 * 32);
  });

  test('HUD, dialogue avec la Pr Ionis et laboratoire', async ({ page }) => {
    await start(page, 'lpc', 'standard');
    await settle(page, 5500); // le toast d'accueil se retire
    await page.screenshot({ path: `${SHOTS}/04-hud.png` });

    await talkTo(page, 'professeure-ionis');
    await expect(page.getByTestId('dialog')).toContainText('Ionis');
    await page.waitForTimeout(1800); // texte affiché en entier
    await page.screenshot({ path: `${SHOTS}/05-dialogue.png` });
    await readDialogue(page);

    const becher = (await api(page, (a) => a.npc('becher')))!;
    await page.evaluate(([x, y]) => (window as unknown as { __ELEMENTA__: Api }).__ELEMENTA__.teleport(x - 20, y + 56, 'up'), [becher.x, becher.y]);
    await expect.poll(() => api(page, (a) => a.zone())).toBe('laboratoire');
    await settle(page, 2000);
    await page.screenshot({ path: `${SHOTS}/06-laboratoire.png` });
  });

  test('atelier modernisé ouvert depuis le dialogue de Bécher', async ({ page }) => {
    await start(page, 'lpc', 'standard', ATELIERS_SAVE);
    await expect(page.getByTestId('hud-quest')).toContainText('Les ateliers de Bécher');
    await talkTo(page, 'professeure-ionis');
    await readDialogue(page, ['Quels ateliers']);
    await talkTo(page, 'becher');
    await readDialogue(page, ['thermostat']);
    await expect(page.getByTestId('lab-panel')).toBeVisible();
    await expect(page.getByTestId('lab-target')).toHaveText("Amène-le à l'état liquide");
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `${SHOTS}/07-atelier.png` });
    // Quitter l'atelier (Échap) ramène dans l'académie, toujours avec le nouveau rendu.
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('lab-panel')).toBeHidden();
    expect(await api(page, (a) => a.art.layered)).toBe(true);
  });
});

test.describe('Art Benchmark — mobile paysage', () => {
  test.use(iphoneLandscape);
  test('jouable au toucher, interface dans l’écran', async ({ page }) => {
    await page.goto('/?art=lpc');
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await page.getByTestId('menu-new').tap();
    await page.getByTestId('start-game').tap();
    await expect(page.getByTestId('touch-stick')).toBeVisible();
    await page.waitForFunction(() => (window as unknown as { __ELEMENTA__?: { player: () => unknown } }).__ELEMENTA__?.player());
    expect(await api(page, (a) => a.zoom())).toBeGreaterThanOrEqual(1);
    await settle(page, 5500);
    await page.screenshot({ path: `${SHOTS}/08-mobile-paysage.png` });
  });
});

test.describe('Art Benchmark — mobile portrait', () => {
  test.use(iphonePortrait);
  test('jouable au toucher, interface dans l’écran', async ({ page }) => {
    await page.goto('/?art=lpc');
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await page.getByTestId('menu-new').tap();
    await page.getByTestId('start-game').tap();
    await expect(page.getByTestId('touch-stick')).toBeVisible();
    await page.waitForFunction(() => (window as unknown as { __ELEMENTA__?: { player: () => unknown } }).__ELEMENTA__?.player());
    await settle(page, 5500);
    await page.screenshot({ path: `${SHOTS}/09-mobile-portrait.png` });
  });
});
