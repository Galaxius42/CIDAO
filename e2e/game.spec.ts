import { expect, test, type Page } from '@playwright/test';

const SHOTS = 'test-results/screens';

type Api = {
  renderer: string;
  player: () => { x: number; y: number; facing: string } | null;
  npc: (id: string) => { x: number; y: number } | null;
  teleport: (x: number, y: number, facing?: string) => void;
  nearNpc: () => string | null;
  zone: () => string | null;
  state: () => {
    xp: number;
    badges: string[];
    quests: Record<string, { status: string; completedObjectives: string[] }>;
  } | null;
};

/** Évalue `fn(window.__ELEMENTA__)` dans la page (API de débogage exposée en dev). */
const api = <T>(page: Page, fn: (a: Api) => T) => page.evaluate(`(${fn.toString()})(window.__ELEMENTA__)`) as Promise<T>;

async function newGame(page: Page, name = 'Camille') {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.getByTestId('menu-new').click();
  await page.getByTestId('player-name').fill(name);
  await page.getByTestId('start-game').click();
  await expect(page.getByTestId('hud-player')).toContainText(name);
  await page.waitForFunction(() => (window as unknown as { __ELEMENTA__?: { player: () => unknown } }).__ELEMENTA__?.player());
}

/** Se place à côté d'un PNJ (sous lui), face à lui, puis ouvre le dialogue avec E. */
async function talkTo(page: Page, npcId: string) {
  const npc = await page.evaluate((id) => (window as unknown as { __ELEMENTA__: Api }).__ELEMENTA__.npc(id), npcId);
  expect(npc).not.toBeNull();
  await page.evaluate(([x, y]) => (window as unknown as { __ELEMENTA__: Api }).__ELEMENTA__.teleport(x, y, 'up'), [npc!.x, npc!.y + 18]);
  await expect.poll(() => api(page, (a) => a.nearNpc())).toBe(npcId);
  // Le jeu ignore les touches pendant 300 ms après la fermeture d'une fenêtre : on réessaie si besoin.
  await expect(async () => {
    await page.keyboard.press('e');
    await expect(page.getByTestId('dialog')).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 10000 });
}

/** Lit le dialogue jusqu'au bout ; à chaque choix, prend celui dont le texte contient `picks[i]`. */
async function readDialogue(page: Page, picks: string[] = []) {
  for (let guard = 0; guard < 40; guard++) {
    if (!(await page.getByTestId('dialog').isVisible())) return;
    const choices = page.locator('[data-testid^=dialog-choice-]');
    // Afficher tout le texte d'un coup, puis continuer
    await page.keyboard.press('Space');
    await page.waitForTimeout(60);
    if (await choices.count()) {
      const pick = picks.shift();
      const target = pick ? choices.filter({ hasText: pick }).first() : choices.first();
      await target.click();
    } else if (await page.getByTestId('dialog').isVisible()) {
      await page.keyboard.press('Space');
    }
    await page.waitForTimeout(80);
  }
  throw new Error('Dialogue sans fin');
}

test('menu principal professionnel avec fond animé', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'ELEMENTA' })).toBeVisible();
  await expect(page.getByTestId('menu-new')).toBeVisible();
  await expect(page.getByRole('link', { name: /Studio enseignant/ })).toBeVisible();
  const canvas = page.locator('#game-container canvas');
  await expect(canvas).toBeVisible();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${SHOTS}/01-menu.png` });
});

test('déplacement au clavier, animation et collisions', async ({ page }) => {
  await newGame(page);
  expect(await api(page, (a) => a.renderer)).toBe('webgl');
  const start = (await api(page, (a) => a.player()))!;

  // Marche vers le haut : le joueur avance puis est bloqué par la fontaine (collision).
  await page.keyboard.down('ArrowUp');
  await page.waitForTimeout(2500);
  await page.keyboard.up('ArrowUp');
  const blocked = (await api(page, (a) => a.player()))!;
  expect(blocked.y).toBeLessThan(start.y - 20);
  expect(blocked.y).toBeGreaterThan(32 * 16); // la fontaine occupe les tuiles 30 à 32
  expect(blocked.facing).toBe('up');

  // ZQSD (AZERTY) : Q va à gauche
  await page.keyboard.down('q');
  await page.waitForTimeout(1200);
  await page.keyboard.up('q');
  const left = (await api(page, (a) => a.player()))!;
  expect(left.x).toBeLessThan(blocked.x - 8);
  expect(left.facing).toBe('left');

  // Un mur ne se traverse pas : depuis le hall, monter contre la façade nord-ouest.
  await page.evaluate(() => (window as unknown as { __ELEMENTA__: Api }).__ELEMENTA__.teleport(17.5 * 16, 13 * 16, 'up'));
  await page.keyboard.down('ArrowUp');
  await page.waitForTimeout(1200);
  await page.keyboard.up('ArrowUp');
  const wall = (await api(page, (a) => a.player()))!;
  expect(wall.y).toBeGreaterThan(12 * 16); // bloqué par le mur (face en y = 10-11)
  await expect.poll(() => api(page, (a) => a.zone())).toBe('grand-hall');
});

test('quête principale complète : dialogues, mini-jeu, XP, badge et sauvegarde', async ({ page }) => {
  await newGame(page, 'Inès');

  // 1. Pr Ionis donne la quête
  await talkTo(page, 'professeure-ionis');
  await page.screenshot({ path: `${SHOTS}/02-dialogue.png` });
  await readDialogue(page, ['prêt']);
  await expect(page.getByTestId('quest-objective')).toContainText('Léo');

  // 2. Léo : révision + mini-quiz (une erreur puis la bonne réponse)
  await talkTo(page, 'leo');
  await readDialogue(page, ['neutrons', "autant d'électrons"]);
  await expect(page.getByTestId('quest-objective')).toContainText('Bécher');
  expect((await api(page, (a) => a.state()))!.xp).toBe(20);

  // 3. Bécher ouvre le banc atomique
  await talkTo(page, 'becher');
  await readDialogue(page, ['Lancer']);
  await expect(page.getByTestId('atom-panel')).toBeVisible();
  await expect(page.getByTestId('atom-target')).toHaveText('Hélium');

  // Erreur pédagogique : 3 protons = lithium
  for (let i = 0; i < 3; i++) await page.getByTestId('add-protons').click();
  await page.getByTestId('atom-validate').click();
  await expect(page.getByTestId('atom-feedback')).toContainText('lithium');
  await page.getByTestId('remove-protons').click();

  const build = async (p: number, n: number, e: number) => {
    // Raccourcis clavier P / N / E
    for (let i = 0; i < p; i++) await page.keyboard.press('p');
    for (let i = 0; i < n; i++) await page.keyboard.press('n');
    for (let i = 0; i < e; i++) await page.keyboard.press('e');
  };
  await build(0, 2, 2); // hélium : 2 p déjà posés + 2 n + 2 e
  await expect(page.getByTestId('atom-analysis')).toContainText('Hélium');
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${SHOTS}/03-atom-builder.png` });
  await page.getByTestId('atom-validate').click();
  await expect(page.getByTestId('atom-feedback')).toContainText('Atome conforme');
  await page.getByTestId('atom-next').click();

  await expect(page.getByTestId('atom-target')).toHaveText('Carbone');
  await build(6, 6, 6);
  await expect(page.getByTestId('atom-analysis')).toContainText('(K)2 (L)4');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('atom-feedback')).toContainText('Atome conforme');
  await page.getByTestId('atom-next').click();

  await expect(page.getByTestId('atom-target')).toHaveText('Oxygène');
  await build(8, 8, 8);
  await page.getByTestId('atom-validate').click();
  await page.getByTestId('atom-next').click();
  await expect(page.getByTestId('atom-complete')).toBeVisible();
  await page.getByTestId('atom-close').click();
  await expect(page.getByTestId('atom-panel')).toBeHidden();
  await expect(page.getByTestId('quest-objective')).toContainText('rapport');

  // 4. Rapport à la Pr Ionis (avec une mauvaise réponse d'abord)
  await talkTo(page, 'professeure-ionis');
  await readDialogue(page, ['neutrons', 'protons']);
  await expect(page.getByTestId('hud-quest')).toContainText('Quête terminée');

  const state = (await api(page, (a) => a.state()))!;
  expect(state.quests['eveil-atome']!.status).toBe('completed');
  expect(state.badges).toContain('atomiste-debutant');
  // 20 (révision) + 30 + 40 + 50 (atomes) + 60 (protocole) + 150 (quête)
  expect(state.xp).toBe(350);
  await expect(page.getByTestId('hud-level')).toHaveText('Niv. 3');
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${SHOTS}/04-quest-complete.png` });

  // 5. Sauvegarde : retour menu puis « Continuer » restaure la progression
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('pause-menu')).toBeVisible();
  await page.getByTestId('pause-save').click();
  await page.getByRole('button', { name: 'Quitter vers le menu' }).click();
  await page.reload();
  await expect(page.getByTestId('menu-continue')).toContainText('Inès');
  await page.getByTestId('menu-continue').click();
  await expect(page.getByTestId('hud-level')).toHaveText('Niv. 3');
  await expect(page.getByTestId('hud-quest')).toContainText('Quête terminée');
});
