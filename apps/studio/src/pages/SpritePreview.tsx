import { Box } from '@mui/material';
import { previewUrl, type WorldInfo } from '../api';

/** Vignette d'une apparence : portrait dédié, ou première image de la feuille (pixel art). */
export function SpritePreview({ sprite, size = 56 }: { sprite: WorldInfo['sprites'][number] | undefined; size?: number }) {
  if (!sprite) return <Box sx={{ width: size, height: size, borderRadius: 1.5, bgcolor: '#eee' }} />;
  const { frame } = sprite.preview;
  const url = previewUrl(sprite.preview);
  if (!frame)
    return <Box component="img" src={url} alt="" sx={{ width: size, height: size, borderRadius: 1.5, imageRendering: 'pixelated', bgcolor: '#2a2140', objectFit: 'cover' }} />;
  // Feuille 4×4 : première image (de face), agrandie à la hauteur demandée.
  const scale = size / frame.h;
  return (
    <Box
      sx={{
        width: size,
        height: size,
        borderRadius: 1.5,
        bgcolor: '#2a2140',
        backgroundImage: `url(${url})`,
        backgroundRepeat: 'no-repeat',
        backgroundSize: `${frame.w * 4 * scale}px ${frame.h * 4 * scale}px`,
        backgroundPosition: `${(size - frame.w * scale) / 2}px 0`,
        imageRendering: 'pixelated',
      }}
    />
  );
}
