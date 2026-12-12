import { describe, expect, it } from 'vitest';
import { DialogueRunner, crossReferenceIssues, parseSave, type DialogueView } from '../src';
import { newSession, readPack } from './helpers';

/** Avance dans un dialogue en choisissant le choix dont le texte contient `pick` à chaque étape. */
function run(runner: DialogueRunner, picks: string[] = []): string[] {
  const seen: string[] = [];
  let view: DialogueView | null = runner.start();
  let guard = 0;
  while (view && guard++ < 50) {
    seen.push(view.nodeId);
    if (view.choices.length) {
      const pick = picks.shift();
      const choice = view.choices.find((c) => pick && c.choice.text.includes(pick)) ?? view.choices[0]!;
      view = runner.choose(choice.index);
    } else view = runner.advance();
  }
  return seen;
}

describe('pack académie', () => {
  it('se charge et se valide sans erreur', async () => {
    const pack = await readPack();
    expect(pack.npcs).toHaveLength(3);
    expect(crossReferenceIssues(pack)).toEqual([]);
  });

  it('permet de finir la quête principale de bout en bout', async () => {
    const s = await newSession();
    const talk = (npc: string, picks?: string[]) => {
      s.notify({ kind: 'talk', npc });
      return run(new DialogueRunner(s, s.pack.dialogues[npc]!), picks);
    };
    const opened: string[] = [];
    s.on('openMinigame', ({ minigame }) => opened.push(minigame));

    expect(talk('becher')).toEqual(['avant']);
    talk('professeure-ionis', ['prêt']);
    expect(s.questStatus('eveil-atome')).toBe('active');
    expect(s.currentObjective('eveil-atome')?.id).toBe('reviser-bibliotheque');

    expect(talk('becher')).toEqual(['trop-tot']);
    const leo = talk('leo', ['neutrons', 'autant d\'électrons']);
    expect(leo).toContain('indice');
    expect(s.currentObjective('eveil-atome')?.id).toBe('rejoindre-labo');

    expect(talk('becher', ['Lancer'])).toEqual(['presentation', 'banc']);
    expect(opened).toEqual(['atomes-fondamentaux']);
    expect(s.currentObjective('eveil-atome')?.id).toBe('construire-atomes');

    s.completeTarget('atomes-fondamentaux', 'He', 30);
    s.completeMinigame('atomes-fondamentaux', 60);
    expect(s.currentObjective('eveil-atome')?.id).toBe('rapport-ionis');

    const xpBefore = s.state.xp;
    talk('professeure-ionis', ['protons']);
    expect(s.questStatus('eveil-atome')).toBe('completed');
    expect(s.state.badges).toContain('atomiste-debutant');
    expect(s.state.xp).toBe(xpBefore + 150);
    expect(s.level.level).toBeGreaterThanOrEqual(2);
    expect(parseSave(s.snapshot())).not.toBeNull();

    // Quête 2 : « Rien ne se perd » (équilibrage d'équations)
    expect(s.trackedQuest()).toBe('equilibre-reactions');
    expect(talk('professeure-ionis', ['phrase'])).toEqual(['lavoisier', 'lavoisier-explication', 'lavoisier-mission']);
    expect(s.questStatus('equilibre-reactions')).toBe('active');
    expect(talk('professeure-ionis')).toEqual(['rappel-reactions']);
    expect(talk('becher', ['Lancer'])).toEqual(['balance']);
    expect(opened.at(-1)).toBe('balance-reactions');
    s.completeTarget('balance-reactions', 'combustion-methane', 40);
    s.completeMinigame('balance-reactions', 60);
    expect(s.currentObjective('equilibre-reactions')?.id).toBe('rapport-lavoisier');
    const seen = talk('professeure-ionis', ['molécules', 'atomes']);
    expect(seen).toContain('rapport-reactions-faux');
    expect(s.questStatus('equilibre-reactions')).toBe('completed');
    expect(s.state.badges).toContain('lavoisier-en-herbe');

    // Quête 3 : les ateliers de Bécher, dans l'ordre
    expect(talk('professeure-ionis', ['Quels'])).toEqual(['apres-quete', 'ateliers-liste', 'ateliers-mission']);
    expect(s.questStatus('ateliers-becher')).toBe('active');
    for (const [node, minigame] of [
      ['atelier-etats', 'etats-matiere'],
      ['atelier-tableau', 'tableau-periodique'],
      ['atelier-ions', 'tests-ions'],
      ['atelier-ph', 'echelle-ph'],
    ] as const) {
      expect(talk('becher', [''])).toEqual([node]);
      expect(opened.at(-1)).toBe(minigame);
      s.completeMinigame(minigame, 50);
    }
    expect(s.questStatus('ateliers-becher')).toBe('completed');
    expect(s.state.badges).toContain('chimiste-de-paillasse');
    expect(talk('professeure-ionis')).toEqual(['ateliers-fin']);
    expect(talk('becher')).toEqual(['entrainement']);
  });
});
