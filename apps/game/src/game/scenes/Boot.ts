import Phaser from 'phaser';
import { LIVE } from '@elementa/core';
import { store } from '../../state/store';
import { packUrl } from '../../state/content';
import { art, artMap, artPackUrl, characterAsset, mapPlayable } from '../../state/art';
import { EventBus, GameEvents } from '../EventBus';

/** Camarades du mode classe : autant de tenues que LIVE.looks. */
export const CLASSMATE_SHEETS = Array.from({ length: LIVE.looks }, (_, i) => `classmate-${i}`);
/** Feuilles toujours chargées ; celles des PNJ viennent du pack de contenu (`npcs.json`). */
export const CHARACTER_SHEETS = ['player', ...CLASSMATE_SHEETS] as const;

/**
 * Feuilles à charger : joueur et camarades (obligatoires), puis PNJ et tenues du contenu quand le pack
 * d'art les fournit (un PNJ d'une région propre au pack LPC n'existe pas en « classic »).
 */
function characterSheets(): string[] {
  const pack = store.get().pack;
  const optional = [...(pack?.npcs.map((n) => n.sprite) ?? []), ...Object.values(pack?.cosmetics ?? {}).map((c) => c.sprite)];
  return [...new Set<string>([...CHARACTER_SHEETS, ...optional.filter((k) => characterAsset(k))])];
}
const FX = ['soft-dot', 'glow', 'sparkle', 'pixel', 'proton', 'neutron', 'electron', 'quest-marker', 'talk-bubble'];

/** Clé du cache où l'on garde le JSON brut d'une carte de pack d'art (re-parsé à chaque création). */
export const rawMapKey = (mapId: string) => `art-map-${mapId}`;

/**
 * Charge les ressources du pack d'art actif (registre graphique, avec replis) + celles du pack
 * de contenu, puis crée les animations déclarées par le registre.
 */
export class Boot extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  preload() {
    const pack = store.get().pack!;
    const lit = store.get().settings.quality !== 'economy';
    for (const key of characterSheets()) {
      const found = characterAsset(key);
      if (!found) throw new Error(`Personnage « ${key} » absent du registre graphique`);
      const { pack: owner, asset } = found;
      this.load.spritesheet({
        key,
        url: artPackUrl(owner.id, asset.file),
        // [diffuse, normal map] : relief sous les lumières dynamiques (WebGL), si fourni.
        ...(asset.normalMap && lit ? { normalMap: artPackUrl(owner.id, asset.normalMap) } : {}),
        frameConfig: { frameWidth: asset.frame.width, frameHeight: asset.frame.height },
      });
    }
    for (const key of FX) this.load.image(key, `assets/fx/${key}.png`);
    for (const map of pack.manifest.maps) {
      const own = artMap(map.id);
      if (own) {
        // Carte propre au pack d'art : tilesets et objets viennent du registre.
        this.load.json(rawMapKey(map.id), artPackUrl(own.pack.id, own.file));
        continue;
      }
      // Carte propre à un autre pack d'art (ex. région LPC en style classique) : non chargée.
      if (!mapPlayable(map) || !map.file || !map.tileset) continue;
      this.load.tilemapTiledJSON(`map-${map.id}`, packUrl(pack.manifest.id, map.file));
      const tiles = packUrl(pack.manifest.id, map.tileset);
      this.load.image(`tiles-${map.id}`, map.tilesetNormal && lit ? [tiles, packUrl(pack.manifest.id, map.tilesetNormal)] : tiles);
    }
    // Tilesets et mobilier du pack d'art (le premier pack de la chaîne qui les définit l'emporte).
    const seen = new Set<string>();
    for (const p of art().chain)
      for (const a of p.assets) {
        if (seen.has(a.id)) continue;
        seen.add(a.id);
        if (a.category === 'tileset') this.load.image(`art-tiles-${a.id}`, artPackUrl(p.id, a.file));
        // Objet animé (porte…) : frames de la taille de la découpe, alignées dans la planche.
        if (a.category === 'prop' && a.frames?.length && a.crop)
          this.load.spritesheet(`prop-${a.id}`, artPackUrl(p.id, a.file), { frameWidth: a.crop.w, frameHeight: a.crop.h });
        else if (a.category === 'prop') this.load.image(`prop-${a.id}`, artPackUrl(p.id, a.file));
      }
  }

  async create() {
    for (const key of characterSheets()) {
      const { asset } = characterAsset(key)!;
      for (const [name, anim] of Object.entries(asset.animations)) {
        this.anims.create({
          key: `${key}-${name}`,
          frames: this.anims.generateFrameNumbers(key, { frames: anim.frames }),
          frameRate: anim.fps,
          repeat: anim.repeat,
          yoyo: anim.yoyo,
        });
      }
    }
    // Les textes Phaser utilisent ces polices : on attend qu'elles soient prêtes.
    await Promise.all([document.fonts.load('16px "Pixelify Sans"'), document.fonts.load('600 16px "Inter Variable"')]).catch(() => undefined);
    // Partie lancée pendant le chargement (clic rapide sur « Continuer ») : on démarre directement en jeu.
    this.scene.start('World', { mode: store.get().session ? 'play' : 'attract' });
    EventBus.emit(GameEvents.SCENE_READY, this);
  }
}
