import { expect, test, type Page } from '@playwright/test';

/**
 * Quête 3 « Les ateliers de Bécher » : les quatre ateliers joués dans un vrai navigateur
 * (changements d'état, tableau périodique, tests d'ions, pH), avec erreurs commentées.
 */
const SHOTS = 'test-results/screens';

type Api = {
  npc: (id: string) => { x: number; y: number } | null;
  teleport: (x: number, y: number, facing?: string) => void;
  nearNpc: () => string | null;
  state: () => { badges: string[]; quests: Record<string, { status: string; completedObjectives: string[] }> } | null;
};
const api = <T>(page: Page, fn: (a: Api) => T) => page.evaluate(`(${fn.toString()})(window.__ELEMENTA__)`) as Promise<T>;

async function talkTo(page: Page, npcId: string) {
  const npc = (await page.evaluate((id) => (window as unknown as { __ELEMENTA__: Api }).__ELEMENTA__.npc(id), npcId))!;
  await page.evaluate(([x, y]) => (window as unknown as { __ELEMENTA__: Api }).__ELEMENTA__.teleport(x, y, 'up'), [npc.x, npc.y + 18]);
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

/** Ouvre l'atelier courant auprès de Bécher. */
async function openAtelier(page: Page, button: string) {
  await talkTo(page, 'becher');
  await readDialogue(page, [button]);
  await expect(page.getByTestId('lab-panel')).toBeVisible();
}

const tap = (page: Page, id: string, times = 1) => (async () => {
  for (let i = 0; i < times; i++) await page.getByTestId(id).click();
})();

async function succeed(page: Page) {
  await page.getByTestId('lab-validate').click();
  await expect(page.getByTestId('lab-feedback')).toHaveClass(/success/);
  await page.getByTestId('lab-next').click();
}

async function finish(page: Page) {
  await expect(page.getByTestId('lab-complete')).toBeVisible();
  await page.getByTestId('lab-close').click();
  await expect(page.getByTestId('lab-panel')).toBeHidden();
}

test('quête 3 « Les ateliers de Bécher » : les quatre ateliers', async ({ page }) => {
  // Long parcours (≈ 90 clics) sous rendu logiciel : chaque clic attend des images stables.
  test.setTimeout(420_000);
  await page.goto('/');
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem(
      'elementa:save:demo',
      JSON.stringify({
        schemaVersion: 1, packId: 'academie-elementa', packVersion: '1.3.0', savedAt: new Date().toISOString(), playTimeSec: 1200,
        player: { name: 'Sacha', map: 'academie', x: 352, y: 400, facing: 'up' },
        xp: 700, flags: ['becher-rencontre'], badges: ['atomiste-debutant', 'lavoisier-en-herbe'],
        quests: {
          'eveil-atome': { status: 'completed', completedObjectives: ['reviser-bibliotheque', 'rejoindre-labo', 'construire-atomes', 'rapport-ionis'] },
          'equilibre-reactions': { status: 'completed', completedObjectives: ['equilibrer-equations', 'rapport-lavoisier'] },
        },
        minigames: {},
      }),
    );
  });
  await page.reload();
  await page.getByTestId('menu-continue').click();
  await page.waitForFunction(() => (window as unknown as { __ELEMENTA__?: { npc: () => unknown } }).__ELEMENTA__?.npc);
  await expect(page.getByTestId('hud-quest')).toContainText('Les ateliers de Bécher');

  await talkTo(page, 'professeure-ionis');
  await readDialogue(page, ['Quels ateliers']);
  await expect(page.getByTestId('quest-objective')).toContainText('thermostat');

  /* 1. États de la matière ------------------------------------------------ */
  await openAtelier(page, 'thermostat');
  await expect(page.getByTestId('lab-target')).toHaveText("Amène-le à l'état liquide");
  await expect(page.getByTestId('matter-temp')).toHaveText('-20 °C');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('lab-feedback')).toContainText("l'état solide, pas liquide");
  await tap(page, 'temp-up', 2);
  await expect(page.getByTestId('matter-state')).toContainText('solide et liquide coexistent');
  await page.getByTestId('lab-validate').click();
  await expect(page.getByTestId('lab-feedback')).toContainText('palier');
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${SHOTS}/40-atelier-etats-palier.png` });
  await tap(page, 'temp-up');
  await page.getByTestId('change-solidification').click();
  await page.getByTestId('lab-validate').click();
  await expect(page.getByTestId('lab-feedback')).toContainText('« Solidification » désigne le passage de l\'état liquide à l\'état solide');
  await page.getByTestId('change-solidification').click();
  await page.getByTestId('change-fusion').click();
  await succeed(page);
  // Eau → vapeur
  await tap(page, 'temp-up-big', 2);
  await page.getByTestId('change-vaporisation').click();
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${SHOTS}/41-atelier-etats-gaz.png` });
  await succeed(page);
  // Éthanol → solide
  await tap(page, 'temp-down-big', 3);
  await expect(page.getByTestId('matter-temp')).toHaveText('-130 °C');
  await page.getByTestId('change-solidification').click();
  await succeed(page);
  // Diazote → liquide
  await tap(page, 'temp-down-big', 4);
  await tap(page, 'temp-down', 2);
  await expect(page.getByTestId('matter-state')).toContainText('liquide');
  await page.getByTestId('change-liquefaction').click();
  await succeed(page);
  await finish(page);
  await expect(page.getByTestId('quest-objective')).toContainText('tableau périodique');

  /* 2. Tableau périodique ------------------------------------------------- */
  await openAtelier(page, 'grand tableau');
  await expect(page.getByTestId('lab-target')).toHaveText('Lithium');
  await expect(page.getByTestId('periodic-config')).toHaveText('(K)2 (L)1');
  await expect(page.getByTestId('cell-1-1')).toHaveText('H');
  await page.getByTestId('cell-2-2').click();
  await page.getByTestId('lab-validate').click();
  await expect(page.getByTestId('lab-feedback')).toContainText('la couche externe porte 1 électron');
  for (const [cell, next] of [
    ['cell-2-1', 'Carbone'],
    ['cell-2-14', 'Oxygène'],
    ['cell-2-16', 'Sodium'],
    ['cell-3-1', 'Chlore'],
    ['cell-3-17', 'Argon'],
  ] as const) {
    await page.getByTestId(cell).click();
    await succeed(page);
    await expect(page.getByTestId('lab-target')).toHaveText(next);
  }
  await page.getByTestId('cell-3-18').click();
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${SHOTS}/42-atelier-tableau.png` });
  await succeed(page);
  await finish(page);

  /* 3. Tests d'ions --------------------------------------------------------- */
  await openAtelier(page, 'tests d');
  await expect(page.getByTestId('lab-target')).toHaveText('Flacon A');
  await page.getByTestId('ion-choice-cuivre-ii').click();
  await page.getByTestId('lab-validate').click();
  await expect(page.getByTestId('lab-feedback')).toContainText('au moins un test');
  await page.getByTestId('reagent-soude').click();
  await expect(page.getByTestId('ion-observations')).toContainText('précipité bleu');
  await page.getByTestId('ion-choice-fer-ii').click();
  await page.getByTestId('lab-validate').click();
  await expect(page.getByTestId('lab-feedback')).toContainText('ne correspondent pas à Fe²⁺');
  await page.getByTestId('ion-choice-cuivre-ii').click();
  await succeed(page);
  await page.getByTestId('reagent-soude').click();
  await expect(page.getByTestId('ion-observations')).toContainText('précipité rouille');
  await page.getByTestId('ion-choice-fer-iii').click();
  await succeed(page);
  await page.getByTestId('reagent-soude').click();
  await page.getByTestId('reagent-nitrate-argent').click();
  await expect(page.getByTestId('ion-observations')).toContainText('noircit à la lumière');
  await page.getByTestId('ion-choice-chlorure').click();
  await succeed(page);
  for (const r of ['soude', 'nitrate-argent', 'chlorure-baryum']) await page.getByTestId(`reagent-${r}`).click();
  await expect(page.getByTestId('ion-observations')).toContainText('Chlorure de baryum : précipité blanc');
  await page.waitForTimeout(1800);
  await page.screenshot({ path: `${SHOTS}/43-atelier-ions.png` });
  await page.getByTestId('ion-choice-sulfate').click();
  await succeed(page);
  await finish(page);

  /* 4. pH -------------------------------------------------------------------- */
  await openAtelier(page, 'pH');
  await expect(page.getByTestId('lab-target')).toHaveText('Jus de citron');
  await page.getByTestId('lab-validate').click();
  await expect(page.getByTestId('lab-feedback')).toContainText('Trempe');
  const measure = async (ph: number, nature: string, dilution?: string) => {
    await page.getByTestId('ph-dip').click();
    await page.getByTestId(`ph-value-${ph}`).click();
    await page.getByTestId(`ph-nature-${nature}`).click();
    if (dilution) await page.getByTestId(`ph-dilution-${dilution}`).click();
  };
  await measure(2, 'basique');
  await page.getByTestId('lab-validate').click();
  await expect(page.getByTestId('lab-feedback')).toContainText('inférieur à 7');
  await page.getByTestId('ph-nature-acide').click();
  await succeed(page);
  await measure(7, 'neutre');
  await succeed(page);
  await measure(10, 'basique');
  await succeed(page);
  await measure(3, 'acide', 'diminue');
  await page.getByTestId('lab-validate').click();
  await expect(page.getByTestId('lab-feedback')).toContainText('se rapproche de 7');
  await page.getByTestId('ph-dilution-augmente').click();
  await succeed(page);
  await measure(13, 'basique', 'diminue');
  await page.waitForTimeout(1600);
  await page.screenshot({ path: `${SHOTS}/44-atelier-ph.png` });
  await succeed(page);
  await finish(page);

  // Quête terminée, badge obtenu
  await expect.poll(() => api(page, (a) => a.state()?.quests['ateliers-becher']?.status)).toBe('completed');
  expect(await api(page, (a) => a.state()?.badges)).toContain('chimiste-de-paillasse');
  await talkTo(page, 'professeure-ionis');
  await expect(page.getByTestId('dialog')).toContainText('chimiste de paillasse');
});
