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
  // Parcours long ; en WebGL logiciel (SwiftShader), les filtres caméra divisent le nombre d'images par seconde.
  test.setTimeout(180_000);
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
  await expect(page.locator('.toast').filter({ hasText: 'Quête terminée' }).first()).toBeVisible();
  // Le HUD propose ensuite la quête suivante
  await expect(page.getByTestId('hud-quest')).toContainText('Rien ne se perd');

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
  await expect(page.getByTestId('hud-quest')).toContainText('Rien ne se perd');
});

test('quête 2 « Rien ne se perd » : balance des réactions', async ({ page }) => {
  // Partie sauvegardée juste après la quête principale (évite de la rejouer)
  await page.goto('/');
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem(
      'elementa:save:demo',
      JSON.stringify({
        schemaVersion: 1, packId: 'academie-elementa', packVersion: '1.1.0', savedAt: new Date().toISOString(), playTimeSec: 600,
        player: { name: 'Noé', map: 'academie', x: 352, y: 400, facing: 'up' },
        xp: 350, flags: ['becher-rencontre'], badges: ['atomiste-debutant'],
        quests: { 'eveil-atome': { status: 'completed', completedObjectives: ['reviser-bibliotheque', 'rejoindre-labo', 'construire-atomes', 'rapport-ionis'] } },
        minigames: { 'atomes-fondamentaux': { completedTargets: ['He', 'C', 'O'], attempts: 4, completed: true } },
      }),
    );
  });
  await page.reload();
  await page.getByTestId('menu-continue').click();
  await page.waitForFunction(() => (window as unknown as { __ELEMENTA__?: { player: () => unknown } }).__ELEMENTA__?.player());
  await expect(page.getByTestId('hud-quest')).toContainText('Rien ne se perd');

  await talkTo(page, 'professeure-ionis');
  await readDialogue(page, ['prêt']);
  await expect(page.getByTestId('quest-objective')).toContainText('balance de Bécher');

  await talkTo(page, 'becher');
  await readDialogue(page, ['Lancer la balance']);
  const panel = page.getByTestId('reaction-panel');
  await expect(panel).toBeVisible();
  const add = async (i: number, n = 1) => {
    for (let k = 0; k < n; k++) await page.getByTestId(`add-coef-${i}`).click();
  };
  const remove = async (i: number) => page.getByTestId(`remove-coef-${i}`).click();

  // 1. Carbone : déjà équilibrée, mais pas avec des coefficients doublés
  await expect(page.getByTestId('reaction-target')).toHaveText('Combustion du carbone');
  for (const i of [0, 1, 2]) await add(i);
  await page.getByTestId('reaction-validate').click();
  await expect(page.getByTestId('reaction-feedback')).toContainText('divise-les tous par 2');
  for (const i of [0, 1, 2]) await remove(i);
  await page.getByTestId('reaction-validate').click();
  await expect(page.getByTestId('reaction-feedback')).toContainText('Équation équilibrée');
  await page.getByTestId('reaction-next').click();

  // 2. Eau : une erreur d'abord, le tableau des atomes guide
  await expect(page.getByTestId('reaction-target')).toHaveText("Formation de l'eau");
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('reaction-feedback')).toContainText('Atomes O (oxygène) : 2 dans les réactifs, 1 dans les produits');
  await expect(page.getByTestId('count-O')).toHaveClass(/diff/);
  await add(2); // 2 H2O
  await expect(page.getByTestId('count-H')).toHaveClass(/diff/);
  await add(0); // 2 H2
  await expect(page.getByTestId('count-H')).toHaveClass(/equal/);
  await expect(page.getByTestId('reaction-equation')).toContainText('2H₂+1O₂→2H₂O');
  await page.waitForTimeout(1200); // laisse la balance se stabiliser
  await page.screenshot({ path: `${SHOTS}/05-balance-reactions.png` });
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('reaction-feedback')).toContainText('Équation équilibrée');
  await page.keyboard.press('Enter');

  // 3. Méthane : CH4 + 2 O2 → CO2 + 2 H2O
  await expect(page.getByTestId('reaction-target')).toHaveText('Combustion du méthane');
  await add(1);
  await add(3);
  await page.getByTestId('reaction-validate').click();
  await expect(page.getByTestId('reaction-feedback')).toContainText('gaz naturel');
  await page.getByTestId('reaction-next').click();

  // 4. Aluminium : 4 Al + 3 O2 → 2 Al2O3
  await add(0, 3);
  await add(1, 2);
  await add(2, 1);
  await page.getByTestId('reaction-validate').click();
  await expect(page.getByTestId('reaction-feedback')).toContainText('feux d');
  await page.getByTestId('reaction-next').click();
  await expect(page.getByTestId('reaction-complete')).toBeVisible();
  await page.getByTestId('reaction-close').click();
  await expect(panel).toBeHidden();
  await expect(page.getByTestId('quest-objective')).toContainText('se conserve');

  // 5. Rapport : ce qui se conserve (une mauvaise réponse d'abord)
  await talkTo(page, 'professeure-ionis');
  await readDialogue(page, ['molécules', 'atomes']);
  const state = (await api(page, (a) => a.state()))!;
  expect(state.quests['equilibre-reactions']!.status).toBe('completed');
  expect(state.badges).toContain('lavoisier-en-herbe');
  // 350 + 20 + 30 + 40 + 50 (équations) + 60 (fin du mini-jeu) + 120 (quête)
  expect(state.xp).toBe(670);
  await expect(page.getByTestId('hud-level')).toHaveText('Niv. 4');
});
