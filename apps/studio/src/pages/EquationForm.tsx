import { Alert, Box, Button, Card, CardContent, IconButton, MenuItem, TextField } from '@mui/material';
import AddIcon from '@mui/icons-material/AddRounded';
import DeleteIcon from '@mui/icons-material/DeleteOutlineRounded';
import { equationIssues, formatFormula, solveEquation, type EquationBalancerConfig, type EquationSpecies, type EquationTarget } from '@elementa/core';
import { Stack, Typography } from '../components/layout';

/** Identifiant kebab-case à partir d'un libellé (« Combustion du soufre » → « combustion-du-soufre »). */
const slug = (label: string) =>
  label
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48) || 'equation';

/** Formulaire de la balance des réactions : les équations s'écrivent en formules brutes (H2O, CO2…). */
export function EquationForm({ cfg, onChange }: { cfg: EquationBalancerConfig; onChange: (c: EquationBalancerConfig) => void }) {
  const set = (fn: (c: EquationBalancerConfig) => void) => {
    const next = structuredClone(cfg);
    fn(next);
    onChange(next);
  };

  const speciesList = (i: number, side: 'reactants' | 'products', title: string) => {
    const list = cfg.targets[i]![side];
    return (
      <Box sx={{ flex: 1 }}>
        <Typography variant="subtitle2" sx={{ mb: 1 }}>{title}</Typography>
        <Stack spacing={1}>
          {list.map((sp, j) => (
            <Stack direction="row" spacing={1} key={j} alignItems="center">
              <TextField
                size="small"
                label="Formule"
                value={sp.formula}
                sx={{ width: 120 }}
                slotProps={{ htmlInput: { 'data-testid': `formula-${i}-${side}-${j}` } }}
                onChange={(e) => set((c) => void (c.targets[i]![side][j]!.formula = e.target.value.replace(/\s/g, '')))}
              />
              <TextField size="small" label="Nom" value={sp.name} sx={{ flex: 1 }} onChange={(e) => set((c) => void (c.targets[i]![side][j]!.name = e.target.value))} />
              <IconButton size="small" aria-label="Retirer l'espèce" disabled={list.length <= 1} onClick={() => set((c) => void c.targets[i]![side].splice(j, 1))}>
                <DeleteIcon fontSize="small" />
              </IconButton>
            </Stack>
          ))}
          <Button
            size="small"
            startIcon={<AddIcon />}
            sx={{ alignSelf: 'flex-start' }}
            disabled={list.length >= 3}
            onClick={() => set((c) => void c.targets[i]![side].push({ formula: '', name: '' } satisfies EquationSpecies))}
          >
            {side === 'reactants' ? 'Ajouter un réactif' : 'Ajouter un produit'}
          </Button>
        </Stack>
      </Box>
    );
  };

  return (
    <>
      <Card>
        <CardContent>
          <Stack spacing={2}>
            <TextField label="Titre" value={cfg.title} onChange={(e) => set((c) => void (c.title = e.target.value))} />
            <TextField label="Consigne" multiline value={cfg.intro} onChange={(e) => set((c) => void (c.intro = e.target.value))} />
            <Stack direction="row" spacing={2} alignItems="center">
              <TextField select label="Niveau" value={cfg.level} onChange={(e) => set((c) => void (c.level = e.target.value as EquationBalancerConfig['level']))} sx={{ width: 160 }}>
                <MenuItem value="college">Collège</MenuItem>
                <MenuItem value="lycee">Lycée</MenuItem>
              </TextField>
              <TextField
                type="number"
                label="Coefficient maximal"
                value={cfg.maxCoefficient}
                helperText="Entre 2 et 12"
                onChange={(e) => set((c) => void (c.maxCoefficient = Number(e.target.value)))}
                sx={{ width: 170 }}
              />
              <TextField type="number" label="XP de fin" value={cfg.completionXp} onChange={(e) => set((c) => void (c.completionXp = Number(e.target.value)))} sx={{ width: 120 }} />
            </Stack>
          </Stack>
        </CardContent>
      </Card>

      <Typography variant="h6">Équations à équilibrer</Typography>
      {cfg.targets.map((t, i) => (
        <Card key={i} sx={{ borderLeft: '6px solid #f59e0b' }}>
          <CardContent>
            <Stack spacing={2}>
              <Stack direction="row" spacing={2} alignItems="flex-start">
                <TextField
                  label="Nom de la transformation"
                  value={t.label}
                  sx={{ flex: 1 }}
                  onChange={(e) =>
                    set((c) => {
                      const tgt = c.targets[i]!;
                      // L'identifiant suit le libellé tant qu'il n'a pas été joué (cible ajoutée dans le studio)
                      if (tgt.id.startsWith('nouvelle-equation')) tgt.id = slug(e.target.value);
                      tgt.label = e.target.value;
                    })
                  }
                />
                <TextField type="number" label="XP" value={t.xp} onChange={(e) => set((c) => void (c.targets[i]!.xp = Number(e.target.value)))} sx={{ width: 90 }} />
                <IconButton onClick={() => set((c) => void c.targets.splice(i, 1))} disabled={cfg.targets.length <= 1} aria-label="Retirer l'équation"><DeleteIcon /></IconButton>
              </Stack>
              <Stack direction="row" spacing={3}>
                {speciesList(i, 'reactants', 'Réactifs')}
                {speciesList(i, 'products', 'Produits')}
              </Stack>
              <EquationPreview target={t} max={cfg.maxCoefficient} index={i} />
              <Stack direction="row" spacing={2}>
                <TextField fullWidth label="Indice" multiline value={t.hint} onChange={(e) => set((c) => void (c.targets[i]!.hint = e.target.value))} />
                <TextField fullWidth label="Le saviez-vous ? (affiché après réussite)" multiline value={t.fact ?? ''} onChange={(e) => set((c) => void (c.targets[i]!.fact = e.target.value || undefined))} />
              </Stack>
            </Stack>
          </CardContent>
        </Card>
      ))}
      <Button
        startIcon={<AddIcon />}
        sx={{ alignSelf: 'flex-start' }}
        data-testid="add-equation"
        onClick={() =>
          set((c) =>
            void c.targets.push({
              id: `nouvelle-equation-${c.targets.length + 1}`,
              label: '',
              reactants: [{ formula: '', name: '' }],
              products: [{ formula: '', name: '' }],
              hint: '',
              xp: 30,
            }),
          )
        }
      >
        Ajouter une équation
      </Button>
    </>
  );
}

/** Aperçu de l'équation et de sa solution, recalculé à chaque frappe. */
function EquationPreview({ target, max, index }: { target: EquationTarget; max: number; index: number }) {
  const incomplete = [...target.reactants, ...target.products].some((s) => !s.formula);
  if (incomplete) return <Alert severity="info">Saisis toutes les formules pour vérifier l'équation.</Alert>;
  const issues = equationIssues(target, max);
  if (issues.length)
    return (
      <Alert severity="warning" data-testid={`equation-preview-${index}`}>
        {issues.join(' · ')}
      </Alert>
    );
  const sol = solveEquation(target, max)!;
  const nr = target.reactants.length;
  const side = (list: EquationSpecies[], offset: number) =>
    list.map((s, j) => `${sol[offset + j] === 1 ? '' : sol[offset + j]}${formatFormula(s.formula)}`).join(' + ');
  return (
    <Alert severity="success" data-testid={`equation-preview-${index}`}>
      Solution attendue : <strong>{side(target.reactants, 0)} → {side(target.products, nr)}</strong>
    </Alert>
  );
}
