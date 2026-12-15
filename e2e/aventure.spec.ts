import { expect, test, type Page } from '@playwright/test';

/**
 * Mode Aventure, parcours complet de « Le mystère de la rivière d'Argent » (pack d'art LPC) :
 * avis de mission, chemin vers la rivière, Maëlle, prélèvements, analyses au kit de terrain
 * (ateliers pH et ions sur leurs cibles), fabrication, complexe abandonné, rencontre en 4 étapes,
 * rapport à la Pr Ionis, menu du joueur (sac, journal, carnet, apparence) et reprise de la sauvegarde.
 * Le joueur est piloté au clavier ; la téléportation (API de debug) raccourcit seulement les trajets.
 */
const SHOTS = 'test-results/screens';

type Thing = { id: string; x: number; y: number; bottom: number; right: number };
type Api = {
  art: { scale: number };
  map: () => string;
  player: () => { x: number; y: number } | null;
  npc: (id: string) => { x: number; y: number } | null;
  nearNpc: () => string | null;
  teleport: (x: number, y: number, facing?: string) => void;
  interactables: () => Thing[];
  nearInteractable: () => string | null;
  state: () => {
    inventory: Record<string, number>;
    discoveries: string[];
    badges: string[];
    cosmetics: { unlocked: string[]; outfit: string | null };
    quests: Record<string, { status: string }>;
    player: { map: string };
  } | null;
};
const api = <T>(page: Page, fn: (a: Api) => T) => page.evaluate(`(${fn.toString()})(window.__ELEMENTA__)`) as Promise<T>;
const state = (page: Page) => api(page, (a) => a.state()!);

async function waitMap(page: Page, id: string) {
  await expect.poll(() => api(page, (a) => (a && a.player() ? a.map() : null)), { timeout: 15_000 }).toBe(id);
  await page.waitForTimeout(400);
}

/** Se place sous l'objet, face à lui, et attend que le jeu le désigne comme objet proche. */
async function standAt(page: Page, id: string) {
  const t = (await api(page, (a) => a.interactables())).find((x) => x.id === id)!;
  expect(t, `objet ${id} sur la carte`).toBeTruthy();
  const s = await api(page, (a) => a.art.scale);
  await page.evaluate(([x, y]) => (window as unknown as { __ELEMENTA__: Api }).__ELEMENTA__.teleport(x as number, y as number, 'up'), [t.x, t.bottom + 12 * s]);
  await expect.poll(() => api(page, (a) => a.nearInteractable())).toBe(id);
}

/** Appuie sur E jusqu'à voir apparaître l'élément attendu (dialogue ou panneau). */
async function pressE(page: Page, expected = 'dialog') {
  await expect(async () => {
    await page.keyboard.press('e');
    await expect(page.getByTestId(expected)).toBeVisible({ timeout: 900 });
  }).toPass({ timeout: 10_000 });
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

async function use(page: Page, id: string, picks: string[] = []) {
  await standAt(page, id);
  await pressE(page);
  await readDialogue(page, picks);
}

async function talkTo(page: Page, npcId: string, picks: string[] = []) {
  const npc = (await page.evaluate((id) => (window as unknown as { __ELEMENTA__: Api }).__ELEMENTA__.npc(id), npcId))!;
  const s = await api(page, (a) => a.art.scale);
  await page.evaluate(([x, y]) => (window as unknown as { __ELEMENTA__: Api }).__ELEMENTA__.teleport(x as number, y as number, 'up'), [npc.x, npc.y + 18 * s]);
  await expect.poll(() => api(page, (a) => a.nearNpc())).toBe(npcId);
  await pressE(page);
  await readDialogue(page, picks);
}

/** Atelier pH ouvert sur une cible : trempe le papier, lit la valeur, conclut. */
async function measurePh(page: Page, ph: number, nature: string) {
  await expect(page.getByTestId('lab-panel')).toBeVisible();
  await page.getByTestId('ph-dip').click();
  await page.getByTestId(`ph-value-${ph}`).click();
  await page.getByTestId(`ph-nature-${nature}`).click();
  await page.getByTestId('lab-validate').click();
  await expect(page.getByTestId('lab-feedback')).toHaveClass(/success/);
  await page.getByTestId('lab-next').click();
}

test('aventure : le mystère de la rivière d’Argent, de l’avis de mission au rapport final', async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto('/?art=lpc');
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem('elementa:settings', JSON.stringify({ v: 2, quality: 'standard', effects: true, reducedMotion: true }));
  });
  await page.reload();
  await page.getByTestId('menu-new').click();
  await page.getByTestId('player-name').fill('Camille');
  await page.getByTestId('start-game').click();
  await waitMap(page, 'academie');

  /* Acte 1 — l'avis de mission et le chemin de la rivière ---------------------------------- */
  await standAt(page, 'chemin-riviere');
  await pressE(page);
  await expect(page.getByTestId('dialog')).toContainText('tableau des missions');
  await readDialogue(page);
  await use(page, 'tableau-missions', ['Accepter']);
  expect((await state(page)).inventory['kit-prelevement']).toBe(1);
  await expect(page.getByTestId('hud-quest')).toContainText("rivière d'Argent");
  await standAt(page, 'chemin-riviere');
  await page.keyboard.press('e');
  await waitMap(page, 'riviere-argent');
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${SHOTS}/70-riviere-arrivee.png` });

  await talkTo(page, 'maelle', ['Pourquoi']);
  await expect(page.getByTestId('quest-objective')).toContainText('amont');

  /* Acte 2 — prélèvements -------------------------------------------------------------------- */
  for (const p of ['amont', 'pont', 'aval']) await use(page, `prelevement-${p}`);
  const inv = (await state(page)).inventory;
  expect([inv['echantillon-amont'], inv['echantillon-pont'], inv['echantillon-aval']]).toEqual([1, 1, 1]);
  await expect(page.getByTestId('quest-objective')).toContainText('pH');
  await page.screenshot({ path: `${SHOTS}/71-prelevement-aval.png` });

  /* Acte 3 — analyses au kit de terrain ----------------------------------------------------- */
  await standAt(page, 'kit-terrain');
  await pressE(page, 'adventure-panel');
  await expect(page.getByTestId('craft-analyse-ph-aval')).toBeDisabled();
  await page.screenshot({ path: `${SHOTS}/72-kit-terrain.png` });
  for (const [recipe, ph, nature] of [['analyse-ph-amont', 7, 'neutre'], ['analyse-ph-pont', 7, 'neutre'], ['analyse-ph-aval', 4, 'acide']] as const) {
    await page.getByTestId(`craft-${recipe}`).click();
    await measurePh(page, ph, nature);
    await expect(page.getByTestId('station-result')).toContainText('✔');
  }
  await page.getByTestId('craft-analyse-ions-aval').click();
  await expect(page.getByTestId('lab-target')).toHaveText("Eau de l'aval");
  await page.getByTestId('reagent-soude').click();
  await expect(page.getByTestId('ion-observations')).toContainText('précipité bleu');
  await page.screenshot({ path: `${SHOTS}/73-analyse-ions.png` });
  await page.getByTestId('ion-choice-cuivre-ii').click();
  await page.getByTestId('lab-validate').click();
  await expect(page.getByTestId('lab-feedback')).toHaveClass(/success/);
  await page.getByTestId('lab-next').click();
  await expect(page.getByTestId('station-result')).toContainText('cuivre II');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('adventure-panel')).toBeHidden();
  expect((await state(page)).discoveries).toEqual(expect.arrayContaining(['echantillon-temoin', 'eau-acide', 'ion-cuivre']));

  // Rapport à Maëlle : un mauvais raisonnement ramène à la question.
  await talkTo(page, 'maelle', ['Toute la rivière', 'neutre en amont', 'Promis']);
  expect((await state(page)).inventory['mortier-pilon']).toBe(1);

  /* Acte 4 — calcaire et poudre --------------------------------------------------------------- */
  await use(page, 'calcaire-nord');
  await standAt(page, 'kit-terrain');
  await pressE(page, 'adventure-panel');
  await page.getByTestId('craft-poudre-calcaire').click();
  await expect(page.getByTestId('station-result')).toContainText('carbonate de calcium');
  await page.getByTestId('panel-close').click();
  expect((await state(page)).inventory['poudre-calcaire']).toBe(1);

  /* Acte 5 — le complexe abandonné ----------------------------------------------------------- */
  await standAt(page, 'porte-complexe');
  await page.keyboard.press('e');
  await waitMap(page, 'complexe');
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${SHOTS}/74-complexe.png` });
  await use(page, 'coffre-archives'); // verrouillé : le code est dans le journal
  expect((await state(page)).inventory['cle-cuve']).toBeUndefined();
  await use(page, 'journal-de-bord');
  await use(page, 'coffre-archives');
  await use(page, 'caisse-outils');
  expect((await state(page)).inventory).toMatchObject({ 'cle-cuve': 1, 'gants-protection': 1, 'journal-complexe': 1 });
  await use(page, 'porte-cuve');

  /* Acte 6 — la cuve instable ----------------------------------------------------------------- */
  await standAt(page, 'cuve-instable');
  await pressE(page, 'adventure-panel');
  await expect(page.getByTestId('phase-origine')).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/75-rencontre-cuve.png` });
  await page.getByTestId('option-1').click();
  await expect(page.getByTestId('encounter-feedback')).toContainText('pH de 7');
  await page.getByTestId('option-0').click();
  await expect(page.getByTestId('phase-fuite')).toBeVisible();
  await page.getByTestId('option-0').click();
  await expect(page.getByTestId('phase-neutraliser')).toBeVisible();
  await page.getByTestId('use-item').click();
  await expect(page.getByTestId('encounter-feedback')).toContainText('Effervescence');
  await page.getByTestId('open-activity').click();
  await measurePh(page, 7, 'neutre');
  await expect(page.getByTestId('encounter-done')).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/76-cuve-stabilisee.png` });
  await page.getByTestId('encounter-done').getByRole('button').click();
  await use(page, 'bureau-chercheur');
  expect((await state(page)).inventory['cristal-resonance']).toBe(1);

  /* Acte 7 — retour à l'académie et rapport ---------------------------------------------------- */
  await standAt(page, 'porte-sortie-complexe');
  await page.keyboard.press('e');
  await waitMap(page, 'riviere-argent');
  await standAt(page, 'chemin-academie');
  await page.keyboard.press('e');
  await waitMap(page, 'academie');
  await talkTo(page, 'professeure-ionis');
  const end = await state(page);
  expect(end.quests['mystere-riviere-argent']!.status).toBe('completed');
  expect(end.badges).toContain('gardien-riviere');
  expect(end.cosmetics.unlocked).toContain('tenue-hydrologue');

  /* Menu du joueur ----------------------------------------------------------------------------- */
  await page.keyboard.press('i');
  await expect(page.getByTestId('bag')).toBeVisible();
  await page.getByTestId('item-cristal-resonance').click();
  await expect(page.getByTestId('item-detail')).toContainText('Fiction');
  await page.screenshot({ path: `${SHOTS}/77-sac.png` });
  await page.keyboard.press('j');
  await expect(page.getByTestId('journal-mystere-riviere-argent')).toContainText('Terminée');
  await page.keyboard.press('c');
  await page.getByTestId('codex-ion-cuivre').click();
  await expect(page.getByTestId('codex-detail')).toContainText('précipité bleu');
  await page.screenshot({ path: `${SHOTS}/78-carnet.png` });
  await page.getByTestId('tab-apparence').click();
  await page.getByTestId('outfit-tenue-hydrologue').click();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('adventure-panel')).toBeHidden();
  expect((await state(page)).cosmetics.outfit).toBe('tenue-hydrologue');
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${SHOTS}/79-tenue-hydrologue.png` });

  /* Reprise de la sauvegarde ------------------------------------------------------------------ */
  await page.reload();
  await page.getByTestId('menu-continue').click();
  await waitMap(page, 'academie');
  const resumed = await state(page);
  expect(resumed.inventory['cristal-resonance']).toBe(1);
  expect(resumed.cosmetics.outfit).toBe('tenue-hydrologue');
  expect(resumed.discoveries.length).toBeGreaterThanOrEqual(8);
});

test('style classique : la rivière d’Argent renvoie vers le style LPC sans planter', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.getByTestId('menu-new').click();
  await page.getByTestId('player-name').fill('Noa');
  await page.getByTestId('start-game').click();
  await waitMap(page, 'academie');
  await use(page, 'tableau-missions', ['Accepter']);
  await standAt(page, 'chemin-riviere');
  await pressE(page);
  await expect(page.getByTestId('dialog')).toContainText('LPC');
  await readDialogue(page);
  expect(await api(page, (a) => a.map())).toBe('academie');
});
