import { artPackUrl, characterAsset, portraitUrl } from '../state/art';

/**
 * Portrait d'un personnage : image dédiée du pack d'art actif si elle existe (ex. LPC),
 * sinon découpage historique de la feuille de sprites 16×24 (frame de face, zone de la tête).
 */
export function Portrait({ sprite, scale = 5, accent, frameRow = 0 }: { sprite: string; scale?: number; accent?: string; frameRow?: number }) {
  const size = 16 * scale;
  const url = portraitUrl(sprite);
  // Feuille résolue par le pack d'art (un PNJ peut emprunter la feuille d'un autre en repli).
  const sheet = characterAsset(sprite);
  const sheetUrl = sheet ? artPackUrl(sheet.pack.id, sheet.asset.file) : `assets/sprites/${sprite}.png`;
  return (
    <div className="portrait" style={{ ['--accent' as string]: accent ?? '#a78bfa', width: size, height: size }}>
      {url ? (
        <div className="portrait-img" style={{ width: size, height: size, backgroundImage: `url(${url})`, backgroundSize: `${size}px ${size}px` }} />
      ) : (
        <div
          className="portrait-img"
          style={{
            width: size,
            height: size,
            backgroundImage: `url(${sheetUrl})`,
            backgroundSize: `${64 * scale}px ${96 * scale}px`,
            backgroundPosition: `0 ${-frameRow * 24 * scale - scale}px`,
          }}
        />
      )}
    </div>
  );
}
