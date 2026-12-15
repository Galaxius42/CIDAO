/**
 * Parcours complet de l'aventure « Le mystère de la rivière d'Argent » sur le vrai pack :
 * la quête principale et les deux quêtes secondaires doivent pouvoir se terminer, dans l'ordre
 * prévu, sans blocage (objets suffisants, portes, rencontre, récompenses).
 */
import { describe, expect, it } from 'vitest';
import { DialogueRunner, interact, type GameSession } from '../src';
import { newSession } from './helpers';

const Q = 'mystere-riviere-argent';

/** Parle à un PNJ (ou lit un dialogue d'objet) en choisissant, à chaque choix, l'option qui contient `pick`. */
function talk(session: GameSession, dialogueId: string, picks: string[] = [], npc?: string) {
  if (npc) session.notify({ kind: 'talk', npc });
  const runner = new DialogueRunner(session, session.pack.dialogues[dialogueId]!);
  let view = runner.start();
  const seen: string[] = [];
  for (let guard = 0; view && guard < 40; guard++) {
    seen.push(view.nodeId);
    if (view.choices.length) {
      const want = picks.shift();
      const c = view.choices.find((x) => want && x.choice.text.includes(want)) ?? view.choices[0]!;
      view = runner.choose(c.index);
    } else view = runner.advance();
  }
  return seen;
}

function use(session: GameSession, id: string) {
  const it = session.pack.interactables.find((i) => i.id === id);
  if (!it) throw new Error(`objet ${id} absent`);
  return interact(session, it);
}

/** Réalise une recette à la station ; l'activité (mini-jeu) est supposée réussie. */
function craft(session: GameSession, id: string) {
  const recipe = session.pack.recipes[id]!;
  if (recipe.activity) session.completeTarget(recipe.activity.minigame, recipe.activity.target, 10, 'test');
  const res = session.craft(recipe);
  expect(res, `recette ${id}`).toMatchObject({ ok: true });
}

const objective = (s: GameSession) => s.currentObjective(Q)?.id;

describe('aventure : le mystère de la rivière d’Argent', () => {
  it('se joue de bout en bout (quête principale + deux quêtes secondaires)', async () => {
    const s = await newSession();

    // Le chemin est fermé tant que la mission n'est pas acceptée.
    expect(use(s, 'chemin-riviere').result).toBe('locked');
    talk(s, 'avis-mission', ['Accepter']);
    expect(s.questStatus(Q)).toBe('active');
    expect(s.count('kit-prelevement')).toBe(1);
    expect(use(s, 'chemin-riviere').go).toEqual({ map: 'riviere-argent', spawn: 'depuis-academie' });

    // Acte 1 : Maëlle
    expect(talk(s, 'maelle', ['Pourquoi'], 'maelle')).toContain('pourquoi');
    expect(objective(s)).toBe('prelever-amont');

    // Acte 2 : prélèvements (dans le désordre : les objectifs d'état se valident en cascade)
    use(s, 'prelevement-aval');
    use(s, 'prelevement-pont');
    expect(objective(s)).toBe('prelever-amont');
    use(s, 'prelevement-amont');
    expect(objective(s)).toBe('analyser-ph');
    expect(use(s, 'prelevement-amont').result).toBe('again'); // point épuisé

    // Acte 3 : analyses, dans l'ordre amont → pont → aval
    expect(s.canCraft(s.pack.recipes['analyse-ph-aval']!).ok).toBe(false);
    craft(s, 'analyse-ph-amont');
    craft(s, 'analyse-ph-pont');
    craft(s, 'analyse-ph-aval');
    craft(s, 'analyse-ions-aval');
    expect(s.save.discoveries).toEqual(expect.arrayContaining(['echantillon-temoin', 'eau-acide', 'ion-cuivre']));
    expect(objective(s)).toBe('rapport-maelle');

    // Un mauvais rapport ramène à la question ; le bon donne la clé et le mortier.
    expect(use(s, 'porte-complexe').result).toBe('locked');
    talk(s, 'maelle', ['Toute la rivière', 'neutre en amont'], 'maelle');
    expect(s.count('mortier-pilon')).toBe(1);
    expect(objective(s)).toBe('preparer-calcaire');

    // Quête secondaire 1 proposée par Maëlle
    talk(s, 'maelle', ['Avec plaisir'], 'maelle');
    expect(s.questStatus('couleurs-rive')).toBe('active');

    // Acte 4 : calcaire et poudre
    use(s, 'calcaire-nord'); // 2 morceaux
    expect(s.count('calcaire')).toBe(2);
    craft(s, 'poudre-calcaire');
    expect(s.count('poudre-calcaire')).toBe(1);
    expect(objective(s)).toBe('explorer-complexe');

    // Acte 5 : le complexe
    expect(use(s, 'porte-complexe').go?.map).toBe('complexe');
    expect(use(s, 'coffre-archives').result).toBe('locked');
    use(s, 'journal-de-bord');
    expect(objective(s)).toBe('stabiliser-cuve');
    use(s, 'coffre-archives');
    expect(s.count('cle-cuve')).toBe(1);
    expect(use(s, 'cuve-instable').result).toBe('locked'); // pas de protection
    use(s, 'caisse-outils');
    expect(use(s, 'bureau-chercheur').result).toBe('locked');
    const start = use(s, 'cuve-instable');
    expect(start.encounter).toBe('cuve-instable');

    // Acte 6 : la rencontre (une erreur, puis les bonnes réponses ; reprise au point de contrôle)
    const enc = s.pack.encounters['cuve-instable']!;
    s.encounterAnswer(enc.id, false);
    s.encounterAnswer(enc.id, true); // origine
    s.encounterAnswer(enc.id, true); // fuite
    expect(s.encounterProgress(enc.id)).toMatchObject({ phase: 2, mistakes: 1, done: false });
    expect(s.encounterUseItem(enc.id)).toBe(true); // poudre de calcaire
    expect(s.count('poudre-calcaire')).toBe(0);
    s.completeTarget('analyse-riviere-ph', 'bassin-traite', 10, 'test');
    s.encounterAnswer(enc.id, true); // vérification
    expect(s.encounterProgress(enc.id).done).toBe(true);
    expect(objective(s)).toBe('cristal');
    use(s, 'bureau-chercheur');
    expect(s.count('cristal-resonance')).toBe(1);
    expect(objective(s)).toBe('rapport-ionis');

    // Acte 7 : rapport à la Pr Ionis → badge, tenue
    talk(s, 'professeure-ionis', [], 'professeure-ionis');
    expect(s.questStatus(Q)).toBe('completed');
    expect(s.save.badges).toContain('gardien-riviere');
    expect(s.save.cosmetics.unlocked).toContain('tenue-hydrologue');
    expect(s.wear('tenue-hydrologue')).toBe(true);
    expect(s.playerSprite()).toBe('player-hydrologue');

    // Quête secondaire 1 : les couleurs de la rive
    use(s, 'fleurs-garance');
    use(s, 'fleurs-bleuet');
    use(s, 'fleurs-souci');
    craft(s, 'extraction-pigments');
    talk(s, 'maelle', [], 'maelle');
    expect(s.questStatus('couleurs-rive')).toBe('completed');
    expect(s.count('encres-vegetales')).toBe(0);

    // Quête secondaire 2 : les pierres de la rivière (le calcaire de l'est se renouvelle)
    talk(s, 'sacha', ['Montre-moi'], 'sacha');
    use(s, 'malachite-nord');
    use(s, 'gravier-berge');
    use(s, 'calcaire-est');
    craft(s, 'test-carbonates');
    talk(s, 'sacha', ['Les trois', 'Le calcaire et la malachite'], 'sacha');
    expect(s.questStatus('pierres-riviere')).toBe('completed');
    expect(s.save.badges).toContain('geologue-amateur');
  });
});
