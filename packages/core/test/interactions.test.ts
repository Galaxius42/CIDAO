import { describe, expect, it } from 'vitest';
import { blocks, crossReferenceIssues, interact, interactableSchema, isOpen, promptFor } from '../src';
import { newSession } from './helpers';

const door = (extra: object = {}) =>
  interactableSchema.parse({ id: 'porte-test', map: 'academie', kind: 'door', label: 'Ouvrir la porte', ...extra });

describe('objets interactifs', () => {
  it('une porte verrouillée s’ouvre quand sa condition devient vraie', async () => {
    const session = await newSession();
    const d = door({ when: { type: 'flag', flag: 'cle' }, lockedText: 'Fermée à clé.', text: 'La porte grince.' });
    session.pack.interactables.push(d);
    expect(blocks(session, d)).toBe(true);
    expect(interact(session, d)).toMatchObject({ result: 'locked', text: 'Fermée à clé.', opened: [] });
    expect(isOpen(session, d)).toBe(false);

    session.setFlag('cle');
    expect(interact(session, d)).toMatchObject({ result: 'used', text: 'La porte grince.', opened: ['porte-test'] });
    expect(isOpen(session, d)).toBe(true);
    expect(blocks(session, d)).toBe(false);
    expect(promptFor(session, d)).toBe('');
  });

  it('un interrupteur ouvre une porte, donne l’XP une seule fois', async () => {
    const session = await newSession();
    const d = door();
    const sw = interactableSchema.parse({
      id: 'boitier', map: 'academie', kind: 'switch', label: 'Appuyer', opens: ['porte-test'],
      effects: [{ type: 'giveXp', amount: 10 }, { type: 'setFlag', flag: 'courant' }], once: true, text: 'Clic !', doneText: 'Déjà actionné.',
    });
    session.pack.interactables.push(d, sw);
    expect(crossReferenceIssues(session.pack)).toEqual([]);
    const xp = session.state.xp;
    expect(interact(session, sw)).toMatchObject({ result: 'used', text: 'Clic !', opened: ['porte-test'] });
    expect(session.state.xp).toBe(xp + 10);
    expect(session.state.flags).toContain('courant');
    expect(isOpen(session, d)).toBe(true);
    expect(interact(session, sw)).toMatchObject({ result: 'again', text: 'Déjà actionné.', opened: [] });
    expect(session.state.xp).toBe(xp + 10);
  });

  it('une porte de passage renvoie sa destination', async () => {
    const session = await newSession();
    const d = door({ go: { map: 'academie', spawn: 'player-start' } });
    expect(blocks(session, d)).toBe(false);
    expect(interact(session, d).go).toEqual({ map: 'academie', spawn: 'player-start' });
    expect(interact(session, d)).toMatchObject({ result: 'again', go: { map: 'academie', spawn: 'player-start' } });
  });

  it('les références croisées signalent carte, destination, dialogue et porte inconnus', async () => {
    const session = await newSession();
    session.pack.interactables.push(
      interactableSchema.parse({
        id: 'x', map: 'lune', kind: 'switch', label: 'Tirer', opens: ['nulle-part'], dialogue: 'absent',
        go: { map: 'mars', spawn: 'a' }, when: { type: 'questStatus', quest: 'inconnue', status: 'active' },
      }),
    );
    const issues = crossReferenceIssues(session.pack).join('\n');
    for (const word of ['lune', 'mars', 'absent', 'nulle-part', 'inconnue']) expect(issues).toContain(word);
  });
});

describe('objets interactifs sur les cartes', () => {
  it('chaque objet a son rectangle et chaque passage son point d’arrivée, sur les deux rendus', async () => {
    const { readFile } = await import('node:fs/promises');
    const path = await import('node:path');
    const { PACK_DIR } = await import('./helpers');
    const { mapContentIssues, interactionRects } = await import('../src');
    const session = await newSession();
    const pack = session.pack;
    for (const [mapId, file] of [
      ['academie', path.join(PACK_DIR, 'maps/academie.tmj')],
      ['reserve', path.join(PACK_DIR, 'maps/reserve.tmj')],
      ['academie', path.join(PACK_DIR, '../../art/lpc/maps/academie.tmj')],
      ['reserve', path.join(PACK_DIR, '../../art/lpc/maps/reserve.tmj')],
    ] as const) {
      const map = JSON.parse(await readFile(file, 'utf8'));
      expect(mapContentIssues(pack, mapId, map, file)).toEqual([]);
      expect(interactionRects(map).size).toBeGreaterThan(0);
      // Un rectangle retiré est signalé.
      const broken = structuredClone(map);
      const layer = (function find(ls: { name: string; layers?: unknown[]; objects?: { name: string }[] }[]): { objects?: { name: string }[] } | undefined {
        for (const l of ls) {
          if (l.name === 'Interactions') return l;
          const sub = l.layers && find(l.layers as never);
          if (sub) return sub;
        }
      })(broken.layers)!;
      layer.objects = layer.objects!.filter((o) => !pack.interactables.some((i) => i.id === o.name));
      expect(mapContentIssues(pack, mapId, broken, file).join('\n')).toContain('absent du calque Interactions');
    }
  });
});
