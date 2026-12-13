import { useEffect, useRef, useState } from 'react';
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, TextField } from '@mui/material';
import UploadIcon from '@mui/icons-material/UploadFileRounded';
import { detectSheet, faceCrop, type ArtLicense, type SheetLayout } from '@elementa/core';
import { Stack, Typography } from '../components/layout';
import { api, ApiError, type AppearanceResult } from '../api';
import { slugify } from './ContentLibrary';

/** Provenances proposées : chacune fixe la licence enregistrée dans le registre graphique. */
const ORIGINS: { id: string; label: string; license: ArtLicense; authorsRequired: boolean; hint: string }[] = [
  {
    id: 'ulpc',
    label: 'Générateur ULPC (Universal LPC Spritesheet Character Generator)',
    license: 'CC-BY-SA-3.0',
    authorsRequired: true,
    hint: 'Le générateur liste les auteur·rices des calques utilisés (fichier de crédits exporté avec la feuille) : collez-les ici.',
  },
  { id: 'own', label: 'Création personnelle ou de l’équipe', license: 'project-original', authorsRequired: false, hint: 'Dessinée par vous ou l’équipe : aucune autre autorisation nécessaire.' },
  { id: 'oga-by', label: 'OpenGameArt — OGA-BY 3.0', license: 'OGA-BY-3.0', authorsRequired: true, hint: 'Citer les auteur·rices indiqué·es sur la page OpenGameArt.' },
  { id: 'cc-by', label: 'Creative Commons BY 4.0', license: 'CC-BY-4.0', authorsRequired: true, hint: 'Citer les auteur·rices.' },
  { id: 'cc-by-sa', label: 'Creative Commons BY-SA 4.0', license: 'CC-BY-SA-4.0', authorsRequired: true, hint: 'Citer les auteur·rices ; partage dans les mêmes conditions.' },
  { id: 'cc0', label: 'Domaine public (CC0)', license: 'CC0-1.0', authorsRequired: false, hint: 'Crédit facultatif mais apprécié.' },
];

interface Picked {
  file: File;
  url: string;
  width: number;
  height: number;
}

const loadImage = (file: File) =>
  new Promise<Picked>((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => resolve({ file, url, width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => reject(new Error('Image illisible : choisir un fichier PNG.'));
    img.src = url;
  });

const toBase64 = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).replace(/^data:[^,]*,/, ''));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });

/** Portrait par défaut : visage découpé dans la frame de face (traitement de l'image fournie, sans retouche). */
async function cropPortrait(sheet: Picked, layout: SheetLayout): Promise<string> {
  const c = faceCrop(layout);
  const img = new Image();
  img.src = sheet.url;
  await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = c.w;
  canvas.height = c.h;
  canvas.getContext('2d')!.drawImage(img, c.x, c.y, c.w, c.h, 0, 0, c.w, c.h);
  return canvas.toDataURL('image/png').replace(/^data:[^,]*,/, '');
}

/** Agrandissement pixel art d'une zone de la feuille (frame de face au repos). */
function FramePreview({ sheet, layout, size = 96 }: { sheet: Picked; layout: SheetLayout; size?: number }) {
  const fw = layout.format === 'classic' ? 16 : 64;
  const fh = layout.format === 'classic' ? 24 : 64;
  const row = layout.format === 'classic' ? 0 : layout.walk + 2;
  const k = size / fh;
  return (
    <Box
      aria-label="Aperçu de face"
      sx={{
        width: fw * k,
        height: size,
        backgroundImage: `url(${sheet.url})`,
        backgroundSize: `${sheet.width * k}px ${sheet.height * k}px`,
        backgroundPosition: `0 ${-row * fh * k}px`,
        imageRendering: 'pixelated',
        bgcolor: '#2a2140',
        borderRadius: 1.5,
      }}
    />
  );
}

/**
 * Fenêtre « Importer une apparence » : feuille de personnage (+ portrait facultatif) envoyée au
 * serveur, qui l'écrit dans le pack d'art et la déclare dans les registres `classic` et `lpc`.
 */
export function AppearanceImport({ open, defaultName, onClose, onImported }: { open: boolean; defaultName: string; onClose: () => void; onImported: (r: AppearanceResult) => void }) {
  const [sheet, setSheet] = useState<Picked | null>(null);
  const [portrait, setPortrait] = useState<Picked | null>(null);
  const [name, setName] = useState(defaultName);
  const [id, setId] = useState('');
  const [idEdited, setIdEdited] = useState(false);
  const [origin, setOrigin] = useState(ORIGINS[0]!.id);
  const [authors, setAuthors] = useState('');
  const [url, setUrl] = useState('');
  const [issues, setIssues] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const sheetInput = useRef<HTMLInputElement>(null);
  const portraitInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setName(defaultName);
    setIdEdited(false);
    setIssues([]);
  }, [open, defaultName]);
  useEffect(() => {
    if (!idEdited) setId(name.trim() ? `npc-${slugify(name)}` : '');
  }, [name, idEdited]);

  const detected = sheet ? detectSheet(sheet.width, sheet.height) : null;
  const layout = detected && !('error' in detected) ? detected : null;
  const chosen = ORIGINS.find((o) => o.id === origin)!;

  const pick = async (input: HTMLInputElement | null, set: (p: Picked | null) => void) => {
    const file = input?.files?.[0];
    if (!file) return;
    try {
      set(await loadImage(file));
      setIssues([]);
    } catch (e) {
      setIssues([(e as Error).message]);
    }
  };

  const submit = async () => {
    if (!sheet || !layout) return;
    setBusy(true);
    try {
      const r = await api.importAppearance({
        id,
        name: name.trim() || id,
        authors: authors.split(/[\n,;]+/).map((a) => a.trim()).filter(Boolean),
        license: chosen.license,
        url: url.trim(),
        sheet: await toBase64(sheet.file),
        portrait: portrait ? await toBase64(portrait.file) : await cropPortrait(sheet, layout),
      });
      onImported(r);
      setSheet(null);
      setPortrait(null);
    } catch (e) {
      setIssues(e instanceof ApiError && e.issues.length ? e.issues : [(e as Error).message]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>Importer une apparence</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <Typography variant="body2" color="text.secondary">
            La feuille est copiée dans le pack d'art et déclarée automatiquement dans les registres (<code>content/art/lpc/artpack.json</code> et{' '}
            <code>content/art/classic/artpack.json</code>) : le personnage existe dans les deux styles graphiques.
          </Typography>
          {issues.length > 0 && <Alert severity="error" data-testid="appearance-issues"><ul style={{ margin: 0, paddingLeft: 16 }}>{issues.map((i) => <li key={i}>{i}</li>)}</ul></Alert>}

          <Stack direction="row" spacing={3} flexWrap="wrap" useFlexGap alignItems="flex-start">
            <Stack spacing={1} sx={{ flex: '1 1 300px' }}>
              <Typography fontWeight={600}>1. Feuille du personnage (PNG)</Typography>
              <input ref={sheetInput} type="file" accept="image/png" hidden data-testid="appearance-sheet" onChange={() => pick(sheetInput.current, setSheet)} />
              <Button variant="outlined" startIcon={<UploadIcon />} onClick={() => sheetInput.current?.click()} sx={{ alignSelf: 'flex-start' }}>
                {sheet ? sheet.file.name : 'Choisir la feuille…'}
              </Button>
              {detected && 'error' in detected && <Alert severity="warning" data-testid="appearance-format">{detected.error}</Alert>}
              {sheet && layout && (
                <Stack direction="row" spacing={2} alignItems="center">
                  <FramePreview sheet={sheet} layout={layout} />
                  <Typography variant="body2" data-testid="appearance-format">
                    Reconnue : {layout.label}.<br />
                    Animations : marche{layout.idle !== undefined ? ', attente' : ''}{layout.emote !== undefined ? ', émotion' : ''}{layout.sit !== undefined ? ', assis' : ''}.
                  </Typography>
                </Stack>
              )}
              <Typography variant="caption" color="text.secondary">
                Formats acceptés : export « universel » du générateur ULPC (832 px de large), feuille LPC ELEMENTA (576 × 1024) ou feuille classique (64 × 96). Poses, ordre des lignes et gabarits : docs/personnages.md.
              </Typography>
            </Stack>
            <Stack spacing={1} sx={{ flex: '1 1 240px' }}>
              <Typography fontWeight={600}>2. Portrait (facultatif, PNG)</Typography>
              <input ref={portraitInput} type="file" accept="image/png" hidden data-testid="appearance-portrait" onChange={() => pick(portraitInput.current, setPortrait)} />
              <Stack direction="row" spacing={1} alignItems="center">
                <Button variant="outlined" startIcon={<UploadIcon />} onClick={() => portraitInput.current?.click()}>
                  {portrait ? portrait.file.name : 'Choisir le portrait…'}
                </Button>
                {portrait && <Button onClick={() => setPortrait(null)}>Retirer</Button>}
              </Stack>
              {portrait ? (
                <Box component="img" src={portrait.url} alt="Portrait" sx={{ width: 96, height: 96, imageRendering: 'pixelated', bgcolor: '#2a2140', borderRadius: 1.5, objectFit: 'contain' }} />
              ) : (
                <Typography variant="caption" color="text.secondary">Sans portrait, le visage est découpé dans la feuille (image de face).</Typography>
              )}
            </Stack>
          </Stack>

          <Typography fontWeight={600}>3. Nom et crédits</Typography>
          <Stack direction="row" spacing={2} flexWrap="wrap" useFlexGap>
            <TextField label="Nom de l'apparence" value={name} onChange={(e) => setName(e.target.value)} sx={{ flex: '1 1 220px' }} slotProps={{ htmlInput: { 'data-testid': 'appearance-name' } }} />
            <TextField label="Identifiant" value={id} onChange={(e) => (setIdEdited(true), setId(e.target.value))} helperText="kebab-case ; réimporter le même identifiant remplace l'image" sx={{ width: 260 }} />
          </Stack>
          <TextField select label="Provenance et licence" value={origin} onChange={(e) => setOrigin(e.target.value)} helperText={chosen.hint} slotProps={{ htmlInput: { 'data-testid': 'appearance-origin' } }}>
            {ORIGINS.map((o) => <MenuItem key={o.id} value={o.id}>{o.label} — {o.license}</MenuItem>)}
          </TextField>
          <TextField
            label={chosen.authorsRequired ? 'Auteur·rices (obligatoire)' : 'Auteur·rices'}
            value={authors}
            onChange={(e) => setAuthors(e.target.value)}
            multiline
            minRows={2}
            placeholder="Un nom par ligne ou séparés par des virgules"
            slotProps={{ htmlInput: { 'data-testid': 'appearance-authors' } }}
          />
          <TextField label="Lien de la source (facultatif)" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" />
          <Alert severity="info">Les packs achetés (licence commerciale) ne passent pas par ici : ils restent hors du dépôt, via <code>pnpm assets:import</code>.</Alert>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Annuler</Button>
        <Button
          variant="contained"
          onClick={submit}
          disabled={busy || !layout || !id || (chosen.authorsRequired && !authors.trim())}
          data-testid="appearance-submit"
        >
          {busy ? 'Import…' : 'Importer'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
