import { describe, expect, it } from 'vitest';
import {
  crossReferenceIssues,
  encounterSchema,
  interact,
  interactableSchema,
  isDepleted,
  itemSchema,
  parseSave,
  questSchema,
  recipeSchema,
  codexEntrySchema,
  cosmeticSchema,
  newSave,
} from '../src';
import { newSession } from './helpers';

/** Session avec un petit jeu d'objets, une station, une recette et une rencontre de test. */
async function setup() {
  const session = await newSession();
  const pack = session.pack;
  for (const raw of [
    { id: 'flacon', name: 'Flacon', description: 'Flacon de prélèvement', category: 'materiel', icon: '🧪', key: true, stack: 1 },
    { id: 'echantillon', name: 'Échantillon d’eau', description: 'Eau prélevée', category: 'echantillon', icon: '💧', stack: 3 },
    { id: 'calcaire', name: 'Calcaire', description: 'Roche', category: 'mineral', icon: '🪨' },
    { id: 'poudre', name: 'Poudre de calcaire', description: 'Calcaire broyé', category: 'substance', icon: '⚪' },
  ])
    pack.items[raw.id] = itemSchema.parse(raw);
  pack.codex['calcaire'] = codexEntrySchema.parse({ id: 'calcaire', category: 'materiau', title: 'Calcaire', icon: '🪨', summary: 'Roche', body: 'Carbonate de calcium.' });
  pack.cosmetics['blouse'] = cosmeticSchema.parse({ id: 'blouse', name: 'Blouse', description: '', sprite: 'player' });
  pack.interactables.push(
    interactableSchema.parse({ id: 'etabli', map: 'academie', kind: 'station', label: 'Utiliser l’établi', station: 'atelier' }),
    interactableSchema.parse({ id: 'source', map: 'academie', kind: 'resource', label: 'Prélever', gather: { item: 'echantillon', tool: 'flacon' } }),
  );
  pack.recipes['broyage'] = recipeSchema.parse({
    id: 'broyage', name: 'Broyer le calcaire', kind: 'fabrication', station: 'atelier', description: '',
    inputs: [{ item: 'calcaire', count: 2 }], tools: ['flacon'], outputs: [{ item: 'poudre', count: 1 }], discover: ['calcaire'], science: 'Le calcaire est du carbonate de calcium.',
  });
  pack.encounters['cuve'] = encounterSchema.parse({
    id: 'cuve', title: 'La cuve', intro: '…', gauge: 'Instabilité', outro: 'Calme.',
    phases: [
      { id: 'p1', title: 'Observer', text: '…', hint: '…', success: 'Bien vu.', solve: { type: 'choice', options: [{ text: 'A', correct: true, feedback: '' }, { text: 'B', feedback: 'Non.' }] } },
      { id: 'p2', title: 'Neutraliser', text: '…', hint: '…', success: 'Neutralisé.', solve: { type: 'item', item: 'poudre', prompt: 'Verser' } },
    ],
    rewards: [{ type: 'unlockCosmetic', cosmetic: 'blouse' }],
  });
  return session;
}

describe('mode Aventure', () => {
  it('le contenu de test est cohérent (références croisées)', async () => {
    const session = await setup();
    expect(crossReferenceIssues(session.pack)).toEqual([]);
    session.pack.recipes['broyage']!.outputs.push({ item: 'inconnu', count: 1 });
    expect(crossReferenceIssues(session.pack).join()).toContain('objet « inconnu » introuvable');
  });

  it('inventaire : piles plafonnées, retrait refusé sous zéro', async () => {
    const session = await setup();
    expect(session.addItem('echantillon', 5)).toBe(3);
    expect(session.count('echantillon')).toBe(3);
    expect(session.removeItem('echantillon', 4)).toBe(false);
    expect(session.removeItem('echantillon', 3)).toBe(true);
    expect(session.state.inventory).toEqual({});
    expect(session.addItem('inconnu')).toBe(0);
  });

  it('récolte : outil requis, point épuisé ensuite', async () => {
    const session = await setup();
    const source = session.pack.interactables.find((i) => i.id === 'source')!;
    expect(interact(session, source)).toMatchObject({ result: 'locked', text: 'Il te faut : Flacon.' });
    session.addItem('flacon');
    expect(interact(session, source)).toMatchObject({ result: 'used', gathered: { item: 'echantillon', count: 1 } });
    expect(isDepleted(session, source)).toBe(true);
    expect(interact(session, source).result).toBe('again');
    expect(session.count('echantillon')).toBe(1);
  });

  it('fabrication atomique : rien sans les ingrédients, aucune duplication', async () => {
    const session = await setup();
    const recipe = session.pack.recipes['broyage']!;
    session.addItem('calcaire', 3);
    expect(session.craft(recipe)).toMatchObject({ ok: false });
    expect(session.count('calcaire')).toBe(3);
    session.addItem('flacon');
    expect(session.craft(recipe).ok).toBe(true);
    expect(session.count('calcaire')).toBe(1);
    expect(session.count('poudre')).toBe(1);
    expect(session.count('flacon')).toBe(1);
    expect(session.state.discoveries).toContain('calcaire');
    // Deuxième tentative : il ne reste qu'un calcaire, la recette est refusée sans rien consommer.
    expect(session.craft(recipe).missing[0]).toContain('Calcaire ×2');
    expect(session.count('calcaire')).toBe(1);
    expect(session.count('poudre')).toBe(1);
  });

  it('objectifs d’état : posséder un objet valide l’objectif, même déjà possédé', async () => {
    const session = await setup();
    session.pack.quests['test'] = questSchema.parse({
      id: 'test', version: '1.0.0', title: 'Test', summary: '', giver: 'professeure-ionis',
      objectives: [{ id: 'avoir', description: 'Avoir de la poudre', trigger: { kind: 'item', item: 'poudre' } }, { id: 'fiche', description: 'Lire', trigger: { kind: 'discover', entry: 'calcaire' } }],
      rewards: { xp: 10, items: [{ item: 'calcaire', count: 2 }], cosmetic: 'blouse' },
    });
    session.addItem('poudre');
    session.startQuest('test');
    expect(session.currentObjective('test')?.id).toBe('fiche');
    session.discover('calcaire');
    expect(session.questStatus('test')).toBe('completed');
    expect(session.count('calcaire')).toBe(2);
    expect(session.state.cosmetics.unlocked).toEqual(['blouse']);
  });

  it('rencontre : une erreur ne fait rien perdre, la phase réussie est un point de contrôle', async () => {
    const session = await setup();
    expect(session.encounterAnswer('cuve', false)).toMatchObject({ phase: 0, mistakes: 1, done: false });
    expect(session.encounterAnswer('cuve', true)).toMatchObject({ phase: 1, done: false });
    // Reprise (sauvegarde rechargée) : la phase 1 est conservée.
    const reloaded = parseSave(JSON.parse(JSON.stringify(session.snapshot())))!;
    expect(reloaded.encounters['cuve']).toEqual({ phase: 1, done: false, mistakes: 1 });
    expect(session.encounterAnswer('cuve', true)).toMatchObject({ phase: 2, done: true });
    expect(session.state.cosmetics.unlocked).toContain('blouse');
    expect(session.wear('blouse')).toBe(true);
    expect(session.playerSprite()).toBe('player');
  });

  it('sauvegarde v1 migrée en v2 (champs du mode Aventure ajoutés)', () => {
    const v1 = { ...newSave('academie-elementa', '1.0.0', 'academie', 1, 2), schemaVersion: 1 } as Record<string, unknown>;
    for (const k of ['inventory', 'discoveries', 'recipes', 'encounters', 'cosmetics']) delete v1[k];
    const save = parseSave(v1)!;
    expect(save.schemaVersion).toBe(2);
    expect(save.inventory).toEqual({});
    expect(save.cosmetics).toEqual({ unlocked: [], outfit: null });
  });
});
