import { useEffect, useState } from 'react';
import { Alert, Box, Button, Card, CardContent, FormControlLabel, IconButton, MenuItem, Snackbar, Switch, TextField } from '@mui/material';
import { Stack, Typography } from '../components/layout';
import ArrowBackIcon from '@mui/icons-material/ArrowBackRounded';
import SaveIcon from '@mui/icons-material/SaveRounded';
import UploadIcon from '@mui/icons-material/UploadFileRounded';
import { npcSchema, type ContentPack, type Npc, type Side } from '@elementa/core';
import { api, ApiError, PACK_ID, type WorldInfo } from '../api';
import { slugify } from './ContentLibrary';
import { flash, takeFlash } from './flash';
import { SpritePreview } from './SpritePreview';
import { AppearanceImport } from './AppearanceImport';

const SIDES: Record<Side, string> = { right: 'à droite de', left: 'à gauche de', below: 'devant (sous)', above: 'derrière (au-dessus de)' };
const IDLE: Record<Npc['idle'], string> = { breathe: 'Respire', hover: 'Flotte', 'look-around': 'Regarde autour' };
const FACING: Record<Npc['facing'], string> = { down: 'Vers le bas', up: 'Vers le haut', left: 'Vers la gauche', right: 'Vers la droite' };

/** Création / modification d'un personnage : identité, apparence, dialogue et place sur la carte. */
export function NpcEditor({ npcId, onBack, onOpen }: { npcId: string; onBack: () => void; onOpen: (path: string) => void }) {
  const isNew = npcId === 'new';
  const [pack, setPack] = useState<ContentPack | null>(null);
  const [world, setWorld] = useState<WorldInfo | null>(null);
  const [npc, setNpc] = useState<Npc | null>(null);
  const [idEdited, setIdEdited] = useState(false);
  const [move, setMove] = useState(isNew);
  const [near, setNear] = useState('player-start');
  const [side, setSide] = useState<Side>('right');
  const [issues, setIssues] = useState<string[]>([]);
  const [saved, setSaved] = useState<string | null>(() => takeFlash());
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    Promise.all([api.pack(PACK_ID), api.world(PACK_ID)]).then(([p, w]) => {
      setPack(p);
      setWorld(w);
      const existing = p.npcs.find((n) => n.id === npcId);
      if (existing) setNpc(structuredClone(existing));
      else if (isNew)
        setNpc({ id: '', name: '', role: '', sprite: w.sprites[0]?.id ?? 'classmate-0', map: p.manifest.start.map, spawn: '', facing: 'down', dialogue: '', idle: 'breathe', accent: '#7c5cd6' });
      else setIssues([`Personnage « ${npcId} » introuvable`]);
    });
  }, [npcId, isNew]);

  if (!npc || !pack || !world) return issues.length ? <Alert severity="error">{issues[0]}</Alert> : <Typography>Chargement…</Typography>;
  const set = (patch: Partial<Npc>) => setNpc({ ...npc, ...patch });
  const setName = (name: string) => {
    if (!isNew || idEdited) return set({ name });
    const id = slugify(name);
    set({ name, id, spawn: `npc-${id}`, dialogue: npc.dialogue === '' || npc.dialogue === npc.id ? id : npc.dialogue });
  };
  const label = (spawn: string) => (spawn === 'player-start' ? 'Point de départ de l’élève' : pack.npcs.find((n) => n.spawn === spawn)?.name ?? spawn);
  const newDialogue = npc.dialogue !== '' && !(npc.dialogue in pack.dialogues);

  const save = async () => {
    const local = npcSchema.safeParse(npc);
    if (!local.success) return setIssues(local.error.issues.map((i) => `${i.path.join('.')} : ${i.message}`));
    try {
      const r = await api.saveNpc(PACK_ID, local.data, move ? { near, side } : undefined);
      setIssues([]);
      const msg = `${r.npc.name} enregistré·e${r.dialogueCreated ? ' (dialogue créé)' : ''} — pack v${r.packVersion}`;
      if (isNew) return (flash(msg), onOpen(`npc/${r.npc.id}`));
      setSaved(msg);
      setMove(false);
    } catch (e) {
      setIssues(e instanceof ApiError && e.issues.length ? e.issues : [(e as Error).message]);
    }
  };

  return (
    <Stack spacing={2} sx={{ maxWidth: 980 }}>
      <Stack direction="row" alignItems="center" spacing={1}>
        <IconButton onClick={onBack} aria-label="Retour"><ArrowBackIcon /></IconButton>
        <Box sx={{ flex: 1 }}>
          <Typography variant="h5">{isNew ? 'Nouveau personnage' : npc.name}</Typography>
          <Typography variant="body2" color="text.secondary">Le personnage apparaît dans les deux styles graphiques (classique et LPC).</Typography>
        </Box>
        {!isNew && <Button onClick={() => onOpen(`dialogue/${npc.dialogue}`)}>Ouvrir son dialogue</Button>}
        <Button variant="contained" startIcon={<SaveIcon />} onClick={save} data-testid="save-npc">Enregistrer</Button>
      </Stack>
      {issues.length > 0 && <Alert severity="error" data-testid="npc-issues"><ul style={{ margin: 0, paddingLeft: 16 }}>{issues.map((i) => <li key={i}>{i}</li>)}</ul></Alert>}

      <Card>
        <CardContent>
          <Stack spacing={2}>
            <Typography variant="h6">Identité</Typography>
            <Stack direction="row" spacing={2} flexWrap="wrap" useFlexGap>
              <TextField label="Nom affiché" value={npc.name} onChange={(e) => setName(e.target.value)} sx={{ flex: '1 1 240px' }} slotProps={{ htmlInput: { 'data-testid': 'npc-name' } }} />
              <TextField label="Rôle" value={npc.role} onChange={(e) => set({ role: e.target.value })} sx={{ flex: '1 1 240px' }} placeholder="ex. Chercheuse invitée" slotProps={{ htmlInput: { 'data-testid': 'npc-role' } }} />
              <TextField
                label="Identifiant"
                value={npc.id}
                disabled={!isNew}
                onChange={(e) => (setIdEdited(true), set({ id: e.target.value, spawn: `npc-${e.target.value}` }))}
                helperText="kebab-case, définitif"
                sx={{ width: 220 }}
              />
            </Stack>
            <Stack direction="row" spacing={2} flexWrap="wrap" useFlexGap alignItems="center">
              <TextField type="color" label="Couleur d'accent" value={npc.accent} onChange={(e) => set({ accent: e.target.value })} sx={{ width: 160 }} />
              <TextField select label="Regard" value={npc.facing} onChange={(e) => set({ facing: e.target.value as Npc['facing'] })} sx={{ width: 180 }}>
                {Object.entries(FACING).map(([k, v]) => <MenuItem key={k} value={k}>{v}</MenuItem>)}
              </TextField>
              <TextField select label="Animation d'attente" value={npc.idle} onChange={(e) => set({ idle: e.target.value as Npc['idle'] })} sx={{ width: 200 }}>
                {Object.entries(IDLE).map(([k, v]) => <MenuItem key={k} value={k}>{v}</MenuItem>)}
              </TextField>
            </Stack>
          </Stack>
        </CardContent>
      </Card>

      <Card>
        <CardContent>
          <Typography variant="h6" sx={{ mb: 1 }}>Apparence</Typography>
          <Stack direction="row" flexWrap="wrap" gap={1} data-testid="sprite-picker">
            {world.sprites.map((s) => (
              <Box
                key={s.id}
                component="button"
                type="button"
                onClick={() => set({ sprite: s.id })}
                title={s.description}
                aria-pressed={npc.sprite === s.id}
                data-testid={`sprite-${s.id}`}
                sx={{ p: 0.5, border: 2, borderColor: npc.sprite === s.id ? 'primary.main' : 'transparent', borderRadius: 2, bgcolor: 'transparent', cursor: 'pointer' }}
              >
                <SpritePreview sprite={s} size={64} />
              </Box>
            ))}
          </Stack>
          <Stack direction="row" spacing={2} alignItems="center" sx={{ mt: 1.5 }} flexWrap="wrap" useFlexGap>
            <Button variant="outlined" startIcon={<UploadIcon />} onClick={() => setImporting(true)} data-testid="import-appearance">
              Importer une apparence…
            </Button>
            <Typography variant="body2" color="text.secondary" sx={{ flex: '1 1 320px' }}>
              Feuille du générateur ULPC (ou feuille classique) et portrait : les fichiers et les registres graphiques sont créés automatiquement.
            </Typography>
          </Stack>
        </CardContent>
      </Card>
      <AppearanceImport
        open={importing}
        defaultName={npc.name}
        onClose={() => setImporting(false)}
        onImported={async (r) => {
          setWorld(await api.world(PACK_ID));
          set({ sprite: r.id });
          setImporting(false);
          setSaved(`Apparence « ${r.id} » importée (${r.label}) — enregistrez le personnage pour l'utiliser`);
        }}
      />

      <Card>
        <CardContent>
          <Stack spacing={2}>
            <Typography variant="h6">Dialogue</Typography>
            <TextField select label="Dialogue" value={npc.dialogue in pack.dialogues ? npc.dialogue : '__new'} onChange={(e) => set({ dialogue: e.target.value === '__new' ? npc.id : e.target.value })} sx={{ maxWidth: 420 }} slotProps={{ htmlInput: { 'data-testid': 'npc-dialogue' } }}>
              <MenuItem value="__new">Nouveau dialogue (créé à l'enregistrement)</MenuItem>
              {Object.values(pack.dialogues).map((d) => <MenuItem key={d.id} value={d.id}>{d.title}</MenuItem>)}
            </TextField>
            {newDialogue && <Alert severity="info">Un dialogue d'accueil « {npc.dialogue} » sera créé : vous pourrez l'écrire dans l'éditeur nodal.</Alert>}
          </Stack>
        </CardContent>
      </Card>

      <Card>
        <CardContent>
          <Stack spacing={2}>
            <Typography variant="h6">Place dans l'académie</Typography>
            {!isNew && <FormControlLabel control={<Switch checked={move} onChange={(e) => setMove(e.target.checked)} />} label="Déplacer le personnage" />}
            {move && (
              <Stack direction="row" spacing={2} flexWrap="wrap" useFlexGap alignItems="center">
                <Typography>Placer</Typography>
                <TextField select size="small" value={side} onChange={(e) => setSide(e.target.value as Side)} sx={{ width: 220 }} slotProps={{ htmlInput: { 'data-testid': 'npc-side' } }}>
                  {Object.entries(SIDES).map(([k, v]) => <MenuItem key={k} value={k}>{v}</MenuItem>)}
                </TextField>
                <TextField select size="small" value={near} onChange={(e) => setNear(e.target.value)} sx={{ width: 280 }} slotProps={{ htmlInput: { 'data-testid': 'npc-near' } }}>
                  {world.spawns.filter((s) => s !== npc.spawn).map((s) => <MenuItem key={s} value={s}>{label(s)}</MenuItem>)}
                </TextField>
              </Stack>
            )}
            <Typography variant="body2" color="text.secondary">
              Le personnage est posé à la place libre la plus proche (ni mur, ni meuble, ni autre personnage) sur chaque carte. Le placement précis à la souris arrive avec l'éditeur de carte.
            </Typography>
          </Stack>
        </CardContent>
      </Card>
      <Snackbar open={!!saved} autoHideDuration={3500} onClose={() => setSaved(null)}>
        <Alert severity="success" variant="filled" data-testid="npc-saved">{saved}</Alert>
      </Snackbar>
    </Stack>
  );
}
