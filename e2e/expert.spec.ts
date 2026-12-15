import { expect, test, type Page } from '@playwright/test';

/**
 * Mode expert : Dr Kelvin ne propose que les épreuves des ateliers déjà réussis ;
 * l'épreuve tire ses questions, compte les essais, pénalise l'indice, chronomètre,
 * diffère les explications, puis enregistre score et record (XP et badge à la 1re réussite).
 */
const SHOTS = 'test-results/screens';

type Save = {
  xp: number;
  badges: string[];
  expert: Record<string, { runs: number; passed: boolean; bestPercent: number; bestStars: number }>;
};
type Api = {
  npc: (id: string) => { x: number; y: number } | null;
  teleport: (x: number, y: number, facing?: string) => void;
  nearNpc: () => string | null;
  state: () => Save | null;
};
const api = <T>(page: Page, fn: (a: Api) => T) => page.evaluate(`(${fn.toString()})(window.__ELEMENTA__)`) as Promise<T>;

/** Recette juste pour chaque atome du banc (protons, neutrons, électrons). */
const RECIPES: Record<string, [number, number, number]> = { Hélium: [2, 2, 2], Carbone: [6, 6, 6], Oxygène: [8, 8, 8] };

async function talkTo(page: Page, npcId: string) {
  const npc = (await page.evaluate((id) => (window as unknown as { __ELEMENTA__: Api }).__ELEMENTA__.npc(id), npcId))!;
  await page.evaluate(([x, y]) => (window as unknown as { __ELEMENTA__: Api }).__ELEMENTA__.teleport(x, y, 'up'), [npc.x, npc.y + 18]);
  await expect.poll(() => api(page, (a) => a.nearNpc())).toBe(npcId);
  await expect(async () => {
    await page.keyboard.press('e');
    await expect(page.getByTestId('dialog')).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 10000 });
}

/** Avance le dialogue de Kelvin jusqu'aux choix. */
async function toChoices(page: Page) {
  const choices = page.locator('[data-testid^=dialog-choice-]');
  await expect(async () => {
    if (!(await choices.count())) await page.keyboard.press('Space');
    await expect(choices.first()).toBeVisible({ timeout: 800 });
  }).toPass({ timeout: 10000 });
  return choices;
}

async function setAtom(page: Page, [p, n, e]: [number, number, number]) {
  // Raccourcis clavier du banc (P, N, E ; Maj pour retirer) : rapides, comme un·e élève entraîné·e.
  for (const [kind, key, want] of [['protons', 'p', p], ['neutrons', 'n', n], ['electrons', 'e', e]] as const) {
    const have = Number(await page.getByTestId(`count-${kind}`).textContent());
    for (let i = 0; i < Math.abs(want - have); i++) await page.keyboard.press(want > have ? key : `Shift+${key.toUpperCase()}`);
    await expect(page.getByTestId(`count-${kind}`)).toHaveText(String(want));
  }
}

async function currentRecipe(page: Page) {
  const name = (await page.getByTestId('atom-target').textContent())!.trim();
  expect(RECIPES[name], `cible inattendue : ${name}`).toBeTruthy();
  return RECIPES[name]!;
}

async function answerRight(page: Page) {
  await setAtom(page, await currentRecipe(page));
  await page.getByTestId('atom-validate').click();
  await expect(page.getByTestId('atom-feedback')).toHaveClass(/success/);
  await expect(page.getByTestId('atom-feedback')).not.toContainText('XP');
}

async function answerWrong(page: Page) {
  const [p, n, e] = await currentRecipe(page);
  await setAtom(page, [p, n, e + 1]); // un ion, jamais un atome neutre attendu
  await page.getByTestId('atom-validate').click();
  await expect(page.getByTestId('atom-feedback')).toHaveClass(/error/);
}

test('mode expert : Dr Kelvin, essais, indice pénalisé, chrono, bilan et record', async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto('/');
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem(
      'elementa:save:demo',
      JSON.stringify({
        schemaVersion: 1, packId: 'academie-elementa', packVersion: '1.6.0', savedAt: new Date().toISOString(), playTimeSec: 900,
        player: { name: 'Sacha', map: 'academie', x: 352, y: 400, facing: 'up' },
        xp: 400, flags: [], badges: ['atomiste-debutant'],
        quests: { 'eveil-atome': { status: 'completed', completedObjectives: ['reviser-bibliotheque', 'rejoindre-labo', 'construire-atomes', 'rapport-ionis'] } },
        minigames: { 'atomes-fondamentaux': { completedTargets: ['He', 'C', 'O'], attempts: 4, completed: true } },
      }),
    );
  });
  await page.reload();
  await page.getByTestId('menu-continue').click();
  await page.waitForFunction(() => (window as unknown as { __ELEMENTA__?: { npc: () => unknown } }).__ELEMENTA__?.npc);

  // Seule l'épreuve de l'atelier réussi est proposée.
  await talkTo(page, 'dr-kelvin');
  const choices = await toChoices(page);
  await expect(choices.filter({ hasText: 'Épreuve expert' })).toHaveCount(1);
  await expect(choices.filter({ hasText: 'Atomes fondamentaux' })).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/expert-1-kelvin.png` });
  await choices.filter({ hasText: 'Atomes fondamentaux' }).click();

  // ── Essai 1 : explications différées, indice pénalisé, questions perdues → non validé.
  await expect(page.getByTestId('expert-hud')).toBeVisible();
  await expect(page.getByTestId('expert-question')).toHaveText('1 / 3');
  await expect(page.getByTestId('expert-timer')).toHaveText(/^0:4\d$/);
  await expect(page.getByTestId('expert-attempts')).toHaveText('2');
  await expect(page.locator('.atom-steps')).toHaveCount(0);

  await answerWrong(page);
  await expect(page.getByTestId('atom-feedback')).toContainText("Ce n'est pas la bonne réponse");
  await expect(page.getByTestId('atom-feedback')).toContainText('Essai restant : 1');
  await expect(page.getByTestId('expert-attempts')).toHaveText('1');
  await expect(page.getByTestId('atom-hint-toggle')).toHaveText(/−25 pts/);
  await page.getByTestId('atom-hint-toggle').click();
  await expect(page.locator('.atom-hint')).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/expert-2-question.png` });
  await answerRight(page);
  await page.getByTestId('atom-next').click();

  await expect(page.getByTestId('expert-question')).toHaveText('2 / 3');
  await expect(page.getByTestId('expert-attempts')).toHaveText('2');
  await answerWrong(page);
  await answerWrong(page);
  // Plus d'essai : la question est perdue, l'explication complète est révélée, le banc est figé.
  await expect(page.getByTestId('atom-feedback')).toContainText('Question perdue');
  await expect(page.getByTestId('atom-validate')).toHaveCount(0);
  const frozen = (await page.getByTestId('count-protons').textContent())!;
  await page.keyboard.press('p');
  await expect(page.getByTestId('count-protons')).toHaveText(frozen);
  await expect(page.getByTestId('atom-feedback')).toContainText('Question perdue');
  await page.getByTestId('atom-next').click();

  await expect(page.getByTestId('expert-question')).toHaveText('3 / 3');
  await answerWrong(page);
  await answerWrong(page);
  await expect(page.getByTestId('atom-next')).toHaveText(/bilan/);
  await page.getByTestId('atom-next').click();

  await expect(page.getByTestId('expert-result')).toBeVisible();
  await expect(page.getByTestId('expert-result')).toContainText('Épreuve non validée');
  await expect(page.getByTestId('expert-solved')).toHaveText('1 / 3');
  await expect(page.getByTestId('expert-first-pass')).toHaveCount(0);
  await expect(page.getByTestId('expert-best')).toContainText('1 essai');
  await page.screenshot({ path: `${SHOTS}/expert-3-echec.png` });
  let save = (await api(page, (a) => a.state()))!;
  expect(save.expert['atomes-fondamentaux']).toMatchObject({ runs: 1, passed: false });
  expect(save.badges).not.toContain('esprit-expert');

  // ── Essai 2 : tout juste du premier coup → validé, XP + badge, record.
  const xpBefore = save.xp;
  await page.getByTestId('expert-retry').click();
  await expect(page.getByTestId('expert-question')).toHaveText('1 / 3');
  for (let q = 0; q < 3; q++) {
    await answerRight(page);
    await page.getByTestId('atom-next').click();
  }
  await expect(page.getByTestId('expert-result')).toContainText('Épreuve réussie');
  await expect(page.getByTestId('expert-solved')).toHaveText('3 / 3');
  await expect(page.getByTestId('expert-first-pass')).toContainText('+40 XP');
  await expect(page.getByTestId('expert-stars').locator('.on')).not.toHaveCount(0);
  await page.screenshot({ path: `${SHOTS}/expert-4-reussite.png` });
  save = (await api(page, (a) => a.state()))!;
  expect(save.expert['atomes-fondamentaux']).toMatchObject({ runs: 2, passed: true });
  expect(save.badges).toContain('esprit-expert');
  // XP de l'épreuve (+40), sans les XP des cibles du mode normal.
  expect(save.xp).toBe(xpBefore + 40);

  // ── Essai 3 : chronomètre par question (45 s, échec) puis abandon (rien d'enregistré).
  await page.getByTestId('expert-retry').click();
  await expect(page.getByTestId('expert-question')).toHaveText('1 / 3');
  await expect(page.getByTestId('atom-feedback')).toContainText('Temps écoulé', { timeout: 60_000 });
  await expect(page.getByTestId('expert-timer')).toHaveText('0:00');
  await expect(page.getByTestId('atom-next')).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/expert-5-chrono.png` });
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('atom-panel')).toBeHidden();
  await expect(page.getByTestId('expert-hud')).toBeHidden();
  save = (await api(page, (a) => a.state()))!;
  expect(save.expert['atomes-fondamentaux']!.runs).toBe(2);
});

test('Dr Kelvin dans le style LPC : visible, accessible, portrait dédié', async ({ page }) => {
  await page.goto('/?art=lpc');
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem('elementa:settings', JSON.stringify({ quality: 'standard', effects: true, reducedMotion: false }));
  });
  await page.reload();
  await page.getByTestId('menu-new').click();
  await page.getByTestId('player-name').fill('Camille');
  await page.getByTestId('start-game').click();
  await page.waitForFunction(() => (window as unknown as { __ELEMENTA__?: { player: () => unknown } }).__ELEMENTA__?.player());
  const pos = await page.evaluate(() => {
    const a = (window as unknown as { __ELEMENTA__: Api & { art: { scale: number } } }).__ELEMENTA__;
    const n = a.npc('dr-kelvin')!;
    a.teleport(n.x, n.y + 18 * a.art.scale, 'up');
    return n;
  });
  expect(pos).toBeTruthy();
  await expect.poll(() => api(page, (a) => a.nearNpc())).toBe('dr-kelvin');
  await expect(async () => {
    await page.keyboard.press('e');
    await expect(page.getByTestId('dialog')).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 10000 });
  // Sans atelier réussi, Kelvin invite d'abord à passer chez Bécher.
  await expect(page.getByTestId('dialog')).toContainText('Réussis d\'abord un atelier');
  await page.waitForTimeout(2500); // fin de l'effet machine à écrire
  await page.screenshot({ path: `${SHOTS}/expert-6-kelvin-lpc.png` });
});
