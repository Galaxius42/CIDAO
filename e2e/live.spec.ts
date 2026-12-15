import { expect, test, type Browser, type Page } from '@playwright/test';

/**
 * Mode classe en direct : un·e enseignant·e (studio) et deux élèves (jeu) dans trois
 * navigateurs distincts, reliés par WebSocket au même serveur.
 */
const STUDIO = 'http://localhost:5184';
const GAME = 'http://localhost:5183';
const SHOTS = 'test-results/screens';

type Mate = { id: string; pseudo: string; x: number; y: number; emote: boolean };
type Api = { teleport: (x: number, y: number, f?: string) => void; classmates: () => Mate[]; player: () => unknown };
const world = <T>(page: Page, fn: (a: Api) => T) => page.evaluate(`(${fn.toString()})(window.__ELEMENTA__)`) as Promise<T>;

async function student(browser: Browser, code: string, pseudo: string, at: [number, number]) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  // Lien d'invitation du studio : le code est prérempli.
  await page.goto(`${GAME}/?classe=${code.toLowerCase()}`);
  await expect(page.getByTestId('class-code')).toHaveValue(code);
  await page.getByTestId('class-pseudo').fill(pseudo);
  await page.getByTestId('class-join').click();
  await expect(page.getByTestId('live-status')).toHaveAttribute('data-status', 'online');
  await page.waitForFunction(() => (window as unknown as { __ELEMENTA__?: Api }).__ELEMENTA__?.player());
  await page.evaluate(([x, y]) => (window as unknown as { __ELEMENTA__: Api }).__ELEMENTA__.teleport(x, y, 'down'), at);
  return page;
}

test('classe en direct : se voir, réagir, défi lancé par le prof et suivi des résultats', async ({ browser }) => {
  test.setTimeout(240_000);
  const prof = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  await prof.goto(`${STUDIO}/#/live`);
  await prof.getByTestId('live-title').fill('4e B — Les atomes');
  await prof.getByTestId('live-create').click();
  const code = (await prof.getByTestId('live-code').textContent())!.trim();
  expect(code).toMatch(/^[A-Z2-9]{6}$/);

  // Code inconnu : message clair
  const lost = await (await browser.newContext()).newPage();
  await lost.goto(GAME);
  await lost.getByTestId('menu-class').click();
  await lost.getByTestId('class-code').fill('ZZZZZZ');
  await lost.getByTestId('class-pseudo').fill('Sam');
  await lost.getByTestId('class-join').click();
  await expect(lost.getByTestId('class-error')).toContainText('Aucune classe');
  await lost.context().close();

  const ines = await student(browser, code, 'Inès', [352, 552]);
  const leo = await student(browser, code, 'Léo', [400, 552]);

  // Le studio voit les deux élèves, dans la cour
  await expect(prof.getByTestId('live-online')).toHaveText('2 élèves en ligne');
  await expect(prof.getByTestId('live-row-Inès')).toContainText('cour');

  // Chacun·e voit l'autre à la bonne place, avec son pseudo
  await expect.poll(() => world(ines, (a) => a.classmates().map((m) => m.pseudo))).toEqual(['Léo']);
  await expect.poll(async () => (await world(leo, (a) => a.classmates()))[0]?.x).toBe(352);
  await expect(ines.getByTestId('live-status')).toContainText('2 en ligne');

  // Déplacement au clavier : Léo voit Inès bouger
  // (quatre pages WebGL logicielles en parallèle : on tient la touche jusqu'au déplacement effectif)
  type Pos = { x: number } | null;
  await ines.keyboard.down('ArrowLeft');
  await expect.poll(async () => ((await ines.evaluate('window.__ELEMENTA__.player()')) as Pos)?.x ?? 999, { timeout: 30_000 }).toBeLessThan(336);
  await ines.keyboard.up('ArrowLeft');
  await expect.poll(async () => (await world(leo, (a) => a.classmates()))[0]!.x, { timeout: 10_000 }).toBeLessThan(340);

  // Réactions : bouton et touche 4 (« J'ai besoin d'aide »)
  await ines.getByTestId('emote-salut').click();
  await expect.poll(async () => (await world(leo, (a) => a.classmates()))[0]!.emote).toBe(true);
  await leo.keyboard.press('4');
  await expect(prof.getByTestId('live-feed')).toContainText("Léo · J'ai besoin d'aide");
  await expect(prof.getByTestId('live-row-Léo')).toContainText("J'ai besoin d'aide");
  await ines.screenshot({ path: `${SHOTS}/30-classe-eleve.png` });

  // Le prof lance un défi : construire l'atome d'oxygène
  await prof.getByTestId('live-target').click();
  await prof.getByTestId('live-target-O').click();
  await prof.getByTestId('live-challenge-start').click();
  await expect(prof.getByTestId('live-challenge-progress')).toHaveText('0 / 2 ont réussi');
  await expect(ines.getByTestId('live-challenge')).toContainText('Oxygène (O)');

  // Inès relève le défi : une erreur puis la bonne réponse
  await ines.getByTestId('challenge-start').click();
  await expect(ines.getByTestId('atom-target')).toHaveText('Oxygène');
  for (let i = 0; i < 7; i++) await ines.keyboard.press('p');
  await ines.getByTestId('atom-validate').click();
  await expect(prof.getByTestId('live-result-Inès')).toContainText('✖ 1 essai');
  await ines.keyboard.press('p');
  for (let i = 0; i < 8; i++) await ines.keyboard.press('n');
  for (let i = 0; i < 8; i++) await ines.keyboard.press('e');
  await ines.getByTestId('atom-validate').click();
  await expect(ines.getByTestId('atom-feedback')).toContainText('Atome conforme');
  await ines.getByTestId('atom-next').click();
  await expect(ines.getByTestId('atom-panel')).toBeHidden();
  await expect(ines.getByTestId('live-challenge')).toContainText('Défi réussi');

  await expect(prof.getByTestId('live-result-Inès')).toContainText('✔ réussi (2 essais)');
  await expect(prof.getByTestId('live-challenge-progress')).toHaveText('1 / 2 ont réussi');
  await expect(prof.getByTestId('live-result-Léo')).toContainText('en cours');
  await prof.screenshot({ path: `${SHOTS}/31-studio-classe-en-direct.png` });

  // Deuxième défi, sur un atelier : mesurer le pH du jus de citron (on arrête d'abord le premier)
  await prof.getByTestId('live-challenge-stop').click();
  await expect(ines.getByTestId('live-challenge')).toBeHidden();
  await prof.getByTestId('live-minigame').click();
  await prof.getByTestId('live-minigame-echelle-ph').click();
  await prof.getByTestId('live-target').click();
  await prof.getByTestId('live-target-jus-citron').click();
  await prof.getByTestId('live-challenge-start').click();
  await expect(prof.getByTestId('live-challenge-progress')).toHaveText('0 / 2 ont réussi');
  await expect(ines.getByTestId('live-challenge')).toContainText('Jus de citron');
  await ines.getByTestId('challenge-start').click();
  await expect(ines.getByTestId('lab-target')).toHaveText('Jus de citron');
  await ines.getByTestId('ph-dip').click();
  await ines.getByTestId('ph-value-2').click();
  await ines.getByTestId('ph-nature-acide').click();
  await ines.getByTestId('lab-validate').click();
  await expect(ines.getByTestId('lab-feedback')).toContainText('Mesure juste');
  await ines.getByTestId('lab-next').click();
  await expect(ines.getByTestId('lab-panel')).toBeHidden();
  await expect(prof.getByTestId('live-result-Inès')).toContainText('✔ réussi (1 essai)');

  // Retrait d'un élève par le prof
  prof.once('dialog', (d) => void d.accept());
  await prof.getByTestId('live-row-Léo').getByRole('button', { name: 'Retirer' }).click();
  await expect(leo.getByTestId('live-status')).toHaveAttribute('data-status', 'ended');
  await expect(prof.getByTestId('live-row-Léo')).toHaveCount(0);
  await expect.poll(() => world(ines, (a) => a.classmates().length)).toBe(0);

  // Fermeture de la classe : la partie d'Inès continue en solo
  await prof.getByTestId('live-close').click();
  await expect(ines.getByTestId('live-status')).toHaveAttribute('data-status', 'ended');
  await expect(ines.getByTestId('hud-player')).toContainText('Inès');

  // Fermer les contextes : sinon leurs jeux (WebGL logiciel) continuent de tourner et ralentissent les tests suivants.
  for (const p of [prof, ines, leo]) await p.context().close();
});
