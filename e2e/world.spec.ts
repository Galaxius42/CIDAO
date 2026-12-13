import { expect, test, type Page } from '@playwright/test';

/**
 * Éditeurs du monde : un personnage et une quête créés dans le studio, sans JSON, puis joués
 * dans le jeu (le jeu de test lit la même copie du contenu que le serveur de test).
 */
const SHOTS = 'test-results/screens';
const STUDIO = 'http://localhost:5184';

type Api = {
  npc: (id: string) => { x: number; y: number } | null;
  teleport: (x: number, y: number, facing?: string) => void;
  nearNpc: () => string | null;
  zone: () => string | null;
  art: { scale: number };
  state: () => { xp: number; quests: Record<string, { status: string; completedObjectives: string[] }> } | null;
};
const api = <T>(page: Page, fn: (a: Api) => T) => page.evaluate(`(${fn.toString()})(window.__ELEMENTA__)`) as Promise<T>;

async function pick(page: Page, label: string, option: string | RegExp) {
  await page.getByRole('combobox', { name: label }).first().click();
  await page.getByRole('option', { name: option }).click();
}

async function talkTo(page: Page, npcId: string) {
  await page.evaluate((id) => {
    const a = (window as unknown as { __ELEMENTA__: Api }).__ELEMENTA__;
    const n = a.npc(id)!;
    a.teleport(n.x, n.y + 18 * a.art.scale, 'up');
  }, npcId);
  await expect.poll(() => api(page, (a) => a.nearNpc())).toBe(npcId);
  await expect(async () => {
    await page.keyboard.press('e');
    await expect(page.getByTestId('dialog')).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 10000 });
}

async function choose(page: Page, text: string) {
  const choice = page.locator('[data-testid^=dialog-choice-]').filter({ hasText: text });
  await expect(async () => {
    if (!(await choice.count())) await page.keyboard.press('Space');
    await expect(choice.first()).toBeVisible({ timeout: 800 });
  }).toPass({ timeout: 10000 });
  await choice.first().click();
}

async function finishDialogue(page: Page) {
  await expect(async () => {
    if (await page.getByTestId('dialog').isVisible()) await page.keyboard.press('Space');
    await expect(page.getByTestId('dialog')).toBeHidden({ timeout: 600 });
  }).toPass({ timeout: 15000 });
}

test('studio : créer un personnage et sa quête, puis la jouer', async ({ page }) => {
  test.setTimeout(240_000);

  // ── Personnage
  await page.goto(`${STUDIO}/#/world`);
  await expect(page.getByTestId('npc-card-becher')).toBeVisible();
  await page.getByTestId('new-npc').click();
  await page.getByTestId('npc-name').fill('Mme Curie');
  await page.getByTestId('npc-role').fill('Chercheuse invitée');
  await page.getByTestId('sprite-classmate-3').click();
  await page.getByRole('combobox').filter({ hasText: 'Point de départ' }).click();
  await page.getByRole('option', { name: 'Pr Ionis' }).click();
  await page.getByTestId('sprite-picker').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${SHOTS}/14-studio-nouveau-personnage.png` });
  await page.getByTestId('save-npc').click();
  await expect(page.getByTestId('npc-saved')).toContainText('dialogue créé');
  await expect(page).toHaveURL(/#\/npc\/mme-curie$/);

  // ── Quête
  await page.goto(`${STUDIO}/#/quest/new`);
  await page.getByTestId('quest-title').fill('Le noyau instable');
  await pick(page, 'Donnée par', 'Mme Curie');
  await page.getByTestId('quest-summary').fill('Mme Curie veut te montrer que certains noyaux se transforment.');
  await page.getByTestId('objective-0-description').fill('Aller au laboratoire');
  await pick(page, 'Validé quand', 'Entrer dans une pièce');
  await pick(page, 'Pièce', 'Laboratoire');
  await page.getByTestId('add-objective').click();
  await page.getByTestId('objective-1-description').fill('Expliquer à Mme Curie ce qu’est un isotope');
  await page.getByTestId('objective-1').getByRole('combobox', { name: 'Repère sur la carte' }).click();
  await page.getByRole('option', { name: 'Mme Curie' }).click();
  await page.getByTestId('save-quest').click();
  await expect(page.getByTestId('quest-saved')).toContainText('v1.0.0');
  await expect(page).toHaveURL(/#\/quest\/le-noyau-instable$/);
  await page.getByTestId('wire-quest').click();
  await expect(page.getByTestId('quest-saved')).toContainText('Dialogue de Mme Curie complété');
  await expect(page.getByTestId('wire-quest')).toHaveText(/Régénérer/);
  await page.getByTestId('objective-0').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${SHOTS}/15-studio-quete.png` });

  await page.goto(`${STUDIO}/#/world`);
  await expect(page.getByTestId('npc-card-mme-curie')).toContainText('Donne « Le noyau instable »');
  await expect(page.getByTestId('quest-row-le-noyau-instable')).toBeVisible();
  // Un personnage qui donne une quête ne peut pas être retiré.
  page.once('dialog', (d) => d.accept());
  await page.getByTestId('delete-npc-mme-curie').click();
  await expect(page.getByTestId('world-issues')).toContainText('mme-curie');
  await page.screenshot({ path: `${SHOTS}/16-studio-monde.png` });

  // ── En jeu
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.getByTestId('menu-new').click();
  await page.getByTestId('player-name').fill('Camille');
  await page.getByTestId('start-game').click();
  await page.waitForFunction(() => (window as unknown as { __ELEMENTA__?: { player: () => unknown } }).__ELEMENTA__?.player());

  await talkTo(page, 'mme-curie');
  await expect(page.getByTestId('dialog')).toContainText('Mme Curie');
  await choose(page, "J'accepte");
  await finishDialogue(page);
  await expect.poll(() => api(page, (a) => a.state()?.quests['le-noyau-instable']?.status)).toBe('active');
  await page.screenshot({ path: `${SHOTS}/17-jeu-quete-creee.png` });

  // Objectif 1 : entrer dans le laboratoire (près de Bécher).
  await page.evaluate(() => {
    const a = (window as unknown as { __ELEMENTA__: Api }).__ELEMENTA__;
    const b = a.npc('becher')!;
    a.teleport(b.x, b.y + 30 * a.art.scale, 'down');
  });
  await expect.poll(() => api(page, (a) => a.zone())).toBe('laboratoire');
  await expect.poll(() => api(page, (a) => a.state()?.quests['le-noyau-instable']?.completedObjectives)).toContain('aller-au-laboratoire');
  await finishDialogue(page).catch(() => undefined);

  // Objectif 2 : le rapport à Mme Curie termine la quête.
  const xp = (await api(page, (a) => a.state()!.xp))!;
  await talkTo(page, 'mme-curie');
  await choose(page, 'Voici ce que j’ai compris');
  await finishDialogue(page);
  await expect.poll(() => api(page, (a) => a.state()?.quests['le-noyau-instable']?.status)).toBe('completed');
  expect((await api(page, (a) => a.state()!.xp))!).toBeGreaterThan(xp);
});
