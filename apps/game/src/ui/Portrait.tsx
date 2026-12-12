/** Portrait pixel art découpé dans la feuille de sprites (frame de face, zone de la tête). */
export function Portrait({ sprite, scale = 5, accent, frameRow = 0 }: { sprite: string; scale?: number; accent?: string; frameRow?: number }) {
  return (
    <div className="portrait" style={{ ['--accent' as string]: accent ?? '#a78bfa', width: 16 * scale, height: 16 * scale }}>
      <div
        className="portrait-img"
        style={{
          width: 16 * scale,
          height: 16 * scale,
          backgroundImage: `url(assets/sprites/${sprite}.png)`,
          backgroundSize: `${64 * scale}px ${96 * scale}px`,
          backgroundPosition: `0 ${-frameRow * 24 * scale - scale}px`,
        }}
      />
    </div>
  );
}
