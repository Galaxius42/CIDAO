import { expect, test } from '@playwright/test';

test.use({ baseURL: 'http://localhost:5184' });
const SHOTS = 'test-results/screens';

test('tableau de bord enseignant avec données fictives', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('Données fictives de démonstration')).toBeVisible();
  await expect(page.getByTestId('kpis')).toContainText('Actifs ces 7 derniers jours');
  const rows = page.getByTestId('students-table').locator('tbody tr');
  await expect(rows).toHaveCount(26);
  await page.screenshot({ path: `${SHOTS}/10-studio-dashboard.png`, fullPage: false });
  await page.getByTestId('class-select').click();
  await page.getByRole('option', { name: '2nde 3' }).click();
  await expect(rows).toHaveCount(22);
});

test('éditeur nodal : modifier une réplique et enregistrer une nouvelle version', async ({ page, request }) => {
  await page.goto('/#/content');
  await expect(page.getByTestId('pack-version')).toHaveText('v1.6.0');
  await page.getByTestId('edit-dialogue-leo').click();
  const flow = page.getByTestId('flow');
  await expect(flow.locator('.react-flow__node')).toHaveCount(9);
  await expect(flow.locator('.react-flow__edge').first()).toBeAttached();
  expect(await flow.locator('.react-flow__edge').count()).toBeGreaterThanOrEqual(7);
  await page.screenshot({ path: `${SHOTS}/11-studio-dialogue-editor.png` });

  await flow.locator('.react-flow__node[data-id="avant"]').click();
  const text = page.getByTestId('node-text').locator('textarea').first();
  await text.fill('Bonjour ! Va voir la Pr Ionis au nord du grand hall, elle a une mission pour toi.');
  await page.getByTestId('save-dialogue').click();
  await expect(page.getByTestId('save-ok')).toContainText('1.0.1');

  // Le contenu servi par l'API a bien changé et le pack est versionné.
  const pack = await (await request.get('/api/packs/academie-elementa')).json();
  expect(pack.dialogues.leo.nodes.avant.text).toContain('elle a une mission pour toi');
  expect(pack.manifest.version).toBe('1.6.1');
});

test('création sans programmation à partir d’un modèle', async ({ page }) => {
  await page.goto('/#/content');
  await page.getByTestId('create-from-template').click();
  await page.getByRole('combobox', { name: 'Modèle' }).click();
  await page.getByRole('option', { name: 'Question à choix multiple' }).click();
  await page.getByLabel('Titre du dialogue').fill('Quiz azote');
  await page.getByLabel('Question', { exact: true }).fill("Combien de protons possède un atome d'azote ?");
  await page.getByLabel('Bonne réponse').fill('7');
  await page.getByTestId('template-submit').click();
  await expect(page).toHaveURL(/#\/dialogue\/quiz-azote$/);
  await expect(page.getByTestId('flow').locator('.react-flow__node')).toHaveCount(3);
  await expect(page.getByTestId('flow')).toContainText("Combien de protons possède un atome d'azote ?");
});

test('balance des réactions : ajouter une équation avec aperçu de la solution', async ({ page }) => {
  await page.goto('/#/content');
  await page.getByTestId('edit-minigame-balance-reactions').click();
  await expect(page.getByRole('heading', { name: 'Balance des réactions' })).toBeVisible();
  // L'aperçu calcule la solution de chaque équation
  await expect(page.getByTestId('equation-preview-2')).toContainText('CH₄ + 2O₂ → CO₂ + 2H₂O');

  await page.getByTestId('add-equation').click();
  await page.getByLabel('Nom de la transformation').nth(4).fill("Synthèse de l'ammoniac");
  await page.getByTestId('formula-4-reactants-0').fill('Xy2');
  await expect(page.getByTestId('equation-preview-4')).toBeHidden();
  await page.getByTestId('formula-4-products-0').fill('NH3');
  await expect(page.getByTestId('equation-preview-4')).toContainText('inconnu');
  await page.getByTestId('formula-4-reactants-0').fill('N2');
  await page.getByRole('button', { name: 'Ajouter un réactif' }).nth(4).click();
  await page.getByTestId('formula-4-reactants-1').fill('H2');
  await expect(page.getByTestId('equation-preview-4')).toContainText('N₂ + 3H₂ → 2NH₃');
  const names = page.getByLabel('Nom', { exact: true });
  await names.nth(13).fill('diazote');
  await names.nth(14).fill('dihydrogène');
  await names.nth(15).fill('ammoniac');
  await page.screenshot({ path: 'test-results/screens/12-studio-balance.png', fullPage: true });

  await page.getByTestId('save-minigame').click();
  await expect(page.getByTestId('minigame-saved')).toContainText('1.1.1');
  const pack = await (await page.request.get('/api/packs/academie-elementa')).json();
  const added = pack.minigames['balance-reactions'].targets[4];
  expect(added.id).toBe('synthese-de-l-ammoniac');
  expect(added.reactants.map((s: { formula: string }) => s.formula)).toEqual(['N2', 'H2']);
});

test('épreuve expert : le professeur règle chrono, essais et nombre de questions', async ({ page }) => {
  await page.goto('/#/content');
  await page.getByTestId('edit-minigame-echelle-ph').click();
  const form = page.getByTestId('expert-form');
  await expect(form).toBeVisible();
  await expect(page.getByTestId('expert-enabled')).toBeChecked();

  // Chrono : temps total de 90 s.
  await page.getByTestId('expert-timer-mode').click();
  await page.getByRole('option', { name: "Temps total de l'épreuve" }).click();
  await page.getByTestId('expert-timer-seconds').fill('90');
  // Essais illimités.
  await page.getByTestId('expert-attempts').click();
  await page.getByRole('option', { name: 'Illimités' }).click();
  // Plus de questions que de cibles : refusé par le serveur (références croisées).
  await page.getByTestId('expert-questions').fill('40');
  await page.getByTestId('save-minigame').click();
  await expect(page.getByTestId('minigame-issues')).toContainText('questions');
  await page.getByTestId('expert-questions').fill('3');
  await form.scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${SHOTS}/13-studio-expert.png` });
  await page.getByTestId('save-minigame').click();
  await expect(page.getByTestId('minigame-saved')).toBeVisible();

  const pack = await (await page.request.get('/api/packs/academie-elementa')).json();
  expect(pack.minigames['echelle-ph'].expert).toMatchObject({ questions: 3, attempts: null, timer: { mode: 'total', seconds: 90 } });

  // Désactiver l'épreuve : le bloc disparaît du contenu.
  // (le message « enregistré » précédent peut encore être affiché : on interroge l'API jusqu'à la nouvelle version)
  await page.getByTestId('expert-enabled').click();
  await page.getByTestId('save-minigame').click();
  await expect
    .poll(async () => {
      const res = await page.request.get('/api/packs/academie-elementa');
      if (!res.ok()) return 'indisponible';
      const after = (await res.json()) as { minigames?: Record<string, { expert?: unknown }> };
      return after.minigames?.['echelle-ph'] ? ('expert' in after.minigames['echelle-ph'] ? 'présent' : 'absent') : 'indisponible';
    })
    .toBe('absent');
});
