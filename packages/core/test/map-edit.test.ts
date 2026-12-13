import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { applyMapEdits, defaultInteractionRect, editableObjects, roleLayer, type TiledMap } from '../src';

const load = (rel: string) => JSON.parse(readFileSync(new URL(`../../../content/${rel}`, import.meta.url), 'utf8')) as TiledMap;
const classic = () => load('packs/academie-elementa/maps/academie.tmj');
const layered = () => load('art/lpc/maps/academie.tmj');

describe('retouches de carte (éditeur du studio)', () => {
  it('liste apparitions, zones, lumières et objets des deux familles de cartes', () => {
    for (const map of [classic(), layered()]) {
      const objs = editableObjects(map);
      expect(objs.find((o) => o.name === 'player-start')).toMatchObject({ role: 'spawn', props: { facing: 'up' } });
      expect(objs.find((o) => o.role === 'zone' && o.name === 'bibliotheque')?.props.title).toBe('Bibliothèque');
      expect(objs.some((o) => o.role === 'light')).toBe(true);
      expect(objs.find((o) => o.name === 'porte-reserve')?.role).toBe('interaction');
    }
  });

  it('déplace, crée (propriétés des voisins) et retire, en gardant les types Tiled', () => {
    const map = layered();
    applyMapEdits(map, [
      { role: 'spawn', name: 'npc-ionis', x: 600.04, y: 300 },
      { role: 'light', name: 'nouvelle-lampe', x: 100, y: 100, props: { color: '#ff0000', radius: 80.6 } },
      { role: 'zone', name: 'salle-test', x: 64, y: 64, w: 64, h: 64, props: { title: 'Salle test' } },
      { role: 'interaction', name: 'porte-bibliotheque', remove: true },
    ]);
    const objs = editableObjects(map);
    expect(objs.find((o) => o.name === 'npc-ionis')).toMatchObject({ x: 600, y: 300 });
    const lamp = roleLayer(map, 'light')!.objects!.find((o) => o.name === 'nouvelle-lampe')!;
    expect(lamp.point).toBe(true);
    expect(lamp.properties).toEqual(expect.arrayContaining([{ name: 'color', type: 'color', value: '#ff0000' }, { name: 'radius', type: 'int', value: 81 }]));
    expect(objs.find((o) => o.name === 'salle-test')?.props).toMatchObject({ title: 'Salle test', 'grade-brightness': expect.any(Number) });
    expect(objs.some((o) => o.name === 'porte-bibliotheque')).toBe(false);
    expect(new Set(editableObjects(map).map((o) => o.name)).size).toBeGreaterThan(10);
  });

  it('refuse un objet hors carte, un rectangle vide ou un nom invalide', () => {
    const map = classic();
    expect(() => applyMapEdits(map, [{ role: 'zone', name: 'trop-loin', x: 9999, y: 0, w: 16, h: 16 }])).toThrow(/hors de la carte/);
    expect(() => applyMapEdits(map, [{ role: 'zone', name: 'vide', x: 0, y: 0, w: 0, h: 16 }])).toThrow(/vide/);
    expect(() => applyMapEdits(map, [{ role: 'light', name: 'Pas Bon', x: 0, y: 0 }])).toThrow(/kebab/);
  });

  it('rectangle par défaut : aligné sur la grille, deux tuiles de haut pour une porte', () => {
    expect(defaultInteractionRect({ tilewidth: 16, tileheight: 16 }, 100, 100, 'door')).toEqual({ x: 96, y: 64, w: 16, h: 32 });
    expect(defaultInteractionRect({ tilewidth: 32, tileheight: 32 }, 100, 100, 'sign')).toEqual({ x: 96, y: 64, w: 32, h: 32 });
  });
});
