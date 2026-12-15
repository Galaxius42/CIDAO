import { useEffect, useState } from 'react';
import {
  Alert, Box, Button, Card, CardContent, IconButton, MenuItem, Snackbar, Switch, FormControlLabel, TextField,
} from '@mui/material';
import { Stack, Typography } from '../components/layout';
import ArrowBackIcon from '@mui/icons-material/ArrowBackRounded';
import SaveIcon from '@mui/icons-material/SaveRounded';
import AddIcon from '@mui/icons-material/AddRounded';
import DeleteIcon from '@mui/icons-material/DeleteOutlineRounded';
import { ELEMENTS, elementBySymbol, MINIGAME_KIND_LABEL, minigameSchema, minigameTargets, type AtomBuilderConfig, type Badge, type MinigameConfig } from '@elementa/core';
import { EquationForm } from './EquationForm';
import { ExpertForm } from './ExpertForm';
import { IonTestsForm, PeriodicTableForm, PhScaleForm, StateChangesForm } from './LabForms';
import { api, ApiError, PACK_ID } from '../api';

/** Éditeur de mini-jeu : charge la configuration, choisit le formulaire selon le type, valide et enregistre. */
export function MinigameEditor({ minigameId, onBack }: { minigameId: string; onBack: () => void }) {
  const [cfg, setCfg] = useState<MinigameConfig | null>(null);
  const [issues, setIssues] = useState<string[]>([]);
  const [saved, setSaved] = useState<string | null>(null);
  const [badges, setBadges] = useState<Record<string, Badge>>({});

  useEffect(() => {
    api.pack(PACK_ID).then((p) => {
      setBadges(p.badges);
      const m = p.minigames[minigameId];
      if (m) setCfg(structuredClone(m));
      else setIssues([`Mini-jeu « ${minigameId} » introuvable`]);
    });
  }, [minigameId]);

  if (!cfg) return issues.length ? <Alert severity="error">{issues[0]}</Alert> : <Typography>Chargement…</Typography>;

  const save = async () => {
    const local = minigameSchema.safeParse(cfg);
    if (!local.success) return setIssues(local.error.issues.map((i) => `${i.path.join('.')} : ${i.message}`));
    try {
      const r = await api.saveMinigame(PACK_ID, cfg);
      setCfg(r);
      setIssues([]);
      setSaved(`Mini-jeu enregistré — version ${r.version}`);
    } catch (e) {
      setIssues(e instanceof ApiError && e.issues.length ? e.issues : [(e as Error).message]);
    }
  };

  return (
    <Stack spacing={2} sx={{ maxWidth: 980 }}>
      <Stack direction="row" alignItems="center" spacing={1}>
        <IconButton onClick={onBack} aria-label="Retour"><ArrowBackIcon /></IconButton>
        <Box sx={{ flex: 1 }}>
          <Typography variant="h5">{cfg.title}</Typography>
          <Typography variant="body2" color="text.secondary">
            {MINIGAME_KIND_LABEL[cfg.type]} · version {cfg.version} · {minigameTargets(cfg).length} cible(s)
          </Typography>
        </Box>
        <Button variant="contained" startIcon={<SaveIcon />} onClick={save} data-testid="save-minigame">Enregistrer</Button>
      </Stack>
      {issues.length > 0 && <Alert severity="error" data-testid="minigame-issues"><ul style={{ margin: 0, paddingLeft: 16 }}>{issues.map((i) => <li key={i}>{i}</li>)}</ul></Alert>}
      <MinigameForm cfg={cfg} onChange={setCfg} />
      <ExpertForm cfg={cfg} onChange={setCfg} badges={badges} />
      <Snackbar open={!!saved} autoHideDuration={3500} onClose={() => setSaved(null)}>
        <Alert severity="success" variant="filled" data-testid="minigame-saved">{saved}</Alert>
      </Snackbar>
    </Stack>
  );
}

/** Formulaire adapté au type de mini-jeu. */
function MinigameForm({ cfg, onChange }: { cfg: MinigameConfig; onChange: (c: MinigameConfig) => void }) {
  switch (cfg.type) {
    case 'atom-builder':
      return <AtomBuilderForm cfg={cfg} onChange={onChange} />;
    case 'equation-balancer':
      return <EquationForm cfg={cfg} onChange={onChange} />;
    case 'state-changes':
      return <StateChangesForm cfg={cfg} onChange={onChange} />;
    case 'periodic-table':
      return <PeriodicTableForm cfg={cfg} onChange={onChange} />;
    case 'ion-tests':
      return <IonTestsForm cfg={cfg} onChange={onChange} />;
    case 'ph-scale':
      return <PhScaleForm cfg={cfg} onChange={onChange} />;
  }
}

/** Formulaire du banc atomique : aucun code, des listes et des champs. */
function AtomBuilderForm({ cfg, onChange }: { cfg: AtomBuilderConfig; onChange: (c: AtomBuilderConfig) => void }) {
  const set = (fn: (c: AtomBuilderConfig) => void) => {
    const next = structuredClone(cfg);
    fn(next);
    onChange(next);
  };

  return (
    <>
      <Card>
        <CardContent>
          <Stack spacing={2}>
            <TextField label="Titre" value={cfg.title} onChange={(e) => set((c) => void (c.title = e.target.value))} />
            <TextField label="Consigne" multiline value={cfg.intro} onChange={(e) => set((c) => void (c.intro = e.target.value))} />
            <Stack direction="row" spacing={2} alignItems="center">
              <TextField select label="Niveau" value={cfg.level} onChange={(e) => set((c) => void (c.level = e.target.value as AtomBuilderConfig['level']))} sx={{ width: 160 }}>
                <MenuItem value="college">Collège</MenuItem>
                <MenuItem value="lycee">Lycée</MenuItem>
              </TextField>
              <FormControlLabel control={<Switch checked={cfg.showShells} onChange={(e) => set((c) => void (c.showShells = e.target.checked))} />} label="Afficher la répartition en couches (K, L, M)" />
              <TextField type="number" label="XP de fin" value={cfg.completionXp} onChange={(e) => set((c) => void (c.completionXp = Number(e.target.value)))} sx={{ width: 120 }} />
            </Stack>
          </Stack>
        </CardContent>
      </Card>
      <Typography variant="h6">Atomes à construire</Typography>
      {cfg.targets.map((t, i) => {
        const el = elementBySymbol(t.symbol);
        return (
          <Card key={i} sx={{ borderLeft: `6px solid ${el?.color ?? '#ccc'}` }}>
            <CardContent>
              <Stack direction="row" spacing={2} alignItems="flex-start">
                <TextField
                  select
                  label="Élément"
                  value={t.symbol}
                  sx={{ width: 190 }}
                  onChange={(e) =>
                    set((c) => {
                      const el2 = elementBySymbol(e.target.value)!;
                      c.targets[i] = { ...c.targets[i]!, symbol: el2.symbol, acceptedNeutrons: [el2.neutrons] };
                    })
                  }
                >
                  {ELEMENTS.map((e) => <MenuItem key={e.symbol} value={e.symbol}>{e.z} · {e.name} ({e.symbol})</MenuItem>)}
                </TextField>
                <TextField
                  label="Neutrons acceptés"
                  helperText={el ? `Isotope courant : ${el.neutrons} (A = ${el.z + el.neutrons})` : ''}
                  value={t.acceptedNeutrons.join(', ')}
                  onChange={(e) => set((c) => void (c.targets[i]!.acceptedNeutrons = e.target.value.split(/[,; ]+/).filter(Boolean).map(Number).filter((n) => Number.isInteger(n) && n >= 0)))}
                  sx={{ width: 180 }}
                />
                <TextField type="number" label="Charge" value={t.charge} onChange={(e) => set((c) => void (c.targets[i]!.charge = Number(e.target.value)))} sx={{ width: 90 }} helperText="0 = neutre" />
                <TextField type="number" label="XP" value={t.xp} onChange={(e) => set((c) => void (c.targets[i]!.xp = Number(e.target.value)))} sx={{ width: 90 }} />
                <Box sx={{ flex: 1 }} />
                <IconButton onClick={() => set((c) => void c.targets.splice(i, 1))} disabled={cfg.targets.length <= 1} aria-label="Retirer"><DeleteIcon /></IconButton>
              </Stack>
              <Stack direction="row" spacing={2} sx={{ mt: 2 }}>
                <TextField fullWidth label="Indice" multiline value={t.hint} onChange={(e) => set((c) => void (c.targets[i]!.hint = e.target.value))} />
                <TextField fullWidth label="Le saviez-vous ? (affiché après réussite)" multiline value={t.fact ?? ''} onChange={(e) => set((c) => void (c.targets[i]!.fact = e.target.value || undefined))} />
              </Stack>
            </CardContent>
          </Card>
        );
      })}
      <Button
        startIcon={<AddIcon />}
        sx={{ alignSelf: 'flex-start' }}
        onClick={() => set((c) => void c.targets.push({ symbol: 'N', acceptedNeutrons: [7], charge: 0, hint: "L'azote a Z = 7.", xp: 40 }))}
      >
        Ajouter un atome
      </Button>
    </>
  );
}
