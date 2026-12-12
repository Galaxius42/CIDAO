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
  await expect(page.getByTestId('pack-version')).toHaveText('v1.0.0');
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
  expect(pack.manifest.version).toBe('1.0.1');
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
