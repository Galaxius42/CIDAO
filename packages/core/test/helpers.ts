import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { loadPack, newSave, GameSession } from '../src';

export const PACK_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../content/packs/academie-elementa');

export const readPack = () => loadPack(async (rel) => JSON.parse(await readFile(path.join(PACK_DIR, rel), 'utf8')));

export async function newSession() {
  const pack = await readPack();
  return new GameSession(pack, newSave(pack.manifest.id, pack.manifest.version, 'academie', 0, 0));
}
