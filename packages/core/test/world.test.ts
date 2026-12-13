import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { artPackSchema, besidePoint, findFreeSpot, isFreeSpot, mapObstacles, removeSpawn, resolveArtAsset, spawnPoints, upsertSpawn, type TiledMap } from '../src';
import { PACK_DIR } from './helpers';

const ART = path.resolve(PACK_DIR, '../../art');
const json = async <T>(f: string) => JSON.parse(await readFile(f, 'utf8')) as T;

describe('cartes : obstacles et placement', () => {
  it('carte 16 px : les murs bloquent, le point de départ est libre', async () => {
    const map = await json<TiledMap>(path.join(PACK_DIR, 'maps/academie.tmj'));
    const obstacles = mapObstacles(map);
    expect(obstacles.length).toBeGreaterThan(50);
    const start = spawnPoints(map).find((o) => o.name === 'player-start')!;
    expect(isFreeSpot(map, obstacles, start.x, start.y, ['player-start'])).toBe(true);
    expect(isFreeSpot(map, obstacles, 4, 4)).toBe(false); // coin de mur
  });

  it('carte en couches : mobilier du registre et rectangles Collisions bloquent', async () => {
    const map = await json<TiledMap>(path.join(ART, 'lpc/maps/academie.tmj'));
    const packs = new Map([['lpc', artPackSchema.parse(await json(path.join(ART, 'lpc/artpack.json')))], ['classic', artPackSchema.parse(await json(path.join(ART, 'classic/artpack.json')))]]);
    const obstacles = mapObstacles(map, (id) => {
      const a = resolveArtAsset(packs, 'lpc', id)?.asset;
      return a?.category === 'prop' && a.collision ? a.collision : null;
    });
    const withoutProps = mapObstacles(map);
    expect(obstacles.length).toBeGreaterThan(withoutProps.length);
    const ionis = spawnPoints(map).find((o) => o.name === 'npc-ionis')!;
    const spot = findFreeSpot(map, obstacles, ...Object.values(besidePoint(map, ionis, 'right')) as [number, number])!;
    expect(spot).not.toBeNull();
    expect(isFreeSpot(map, obstacles, spot.x, spot.y)).toBe(true);
    // Jamais sur un autre personnage.
    expect(Math.hypot(spot.x - ionis.x, spot.y - ionis.y)).toBeGreaterThan(map.tilewidth * 0.8);
  });

  it('ajoute, déplace et retire un point d’apparition', async () => {
    const map = await json<TiledMap>(path.join(PACK_DIR, 'maps/academie.tmj'));
    const n = spawnPoints(map).length;
    const id0 = map.nextobjectid!;
    const o = upsertSpawn(map, 'npc-test', 100, 120);
    expect(o).toMatchObject({ id: id0, type: 'spawn', point: true });
    upsertSpawn(map, 'npc-test', 50, 60);
    expect(spawnPoints(map)).toHaveLength(n + 1);
    expect(spawnPoints(map).find((p) => p.name === 'npc-test')).toMatchObject({ x: 50, y: 60 });
    expect(removeSpawn(map, 'npc-test')).toBe(true);
    expect(spawnPoints(map)).toHaveLength(n);
  });
});
