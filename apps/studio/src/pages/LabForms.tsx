import type { ReactNode } from 'react';
import { Alert, Button, Card, CardContent, Checkbox, FormControlLabel, IconButton, MenuItem, Switch, TextField } from '@mui/material';
import AddIcon from '@mui/icons-material/AddRounded';
import DeleteIcon from '@mui/icons-material/DeleteOutlineRounded';
import {
  ELEMENTS,
  IONS,
  ionTargetIssues,
  matterAt,
  matterIssues,
  MATTER_STATES,
  periodicCell,
  phColor,
  phIssues,
  phNature,
  REAGENTS,
  STATE_LABEL,
  type IonTestsConfig,
  type LabConfig,
  type PeriodicTableConfig,
  type PhScaleConfig,
  type StateChangesConfig,
} from '@elementa/core';
import { Stack, Typography } from '../components/layout';

/**
 * Formulaires des ateliers (états de la matière, tableau périodique, tests d'ions, pH) :
 * des listes et des champs, avec un aperçu de validation par cible.
 */
type Setter<C> = (fn: (c: C) => void) => void;

function useSetter<C>(cfg: C, onChange: (c: C) => void): Setter<C> {
  return (fn) => {
    const next = structuredClone(cfg);
    fn(next);
    onChange(next);
  };
}

const num = (v: string) => (v === '' || v === '-' ? 0 : Number(v));

/** Titre, consigne, niveau, XP de fin + réglages propres au type. */
function CommonCard<C extends LabConfig>({ cfg, set, children }: { cfg: C; set: Setter<C>; children?: ReactNode }) {
  return (
    <Card>
      <CardContent>
        <Stack spacing={2}>
          <TextField label="Titre" value={cfg.title} onChange={(e) => set((c) => void (c.title = e.target.value))} />
          <TextField label="Consigne" multiline value={cfg.intro} onChange={(e) => set((c) => void (c.intro = e.target.value))} />
          <Stack direction="row" spacing={2} alignItems="center" flexWrap="wrap" useFlexGap>
            <TextField select label="Niveau" value={cfg.level} onChange={(e) => set((c) => void (c.level = e.target.value as C['level']))} sx={{ width: 160 }}>
              <MenuItem value="college">Collège</MenuItem>
              <MenuItem value="lycee">Lycée</MenuItem>
            </TextField>
            <TextField type="number" label="XP de fin" value={cfg.completionXp} onChange={(e) => set((c) => void (c.completionXp = num(e.target.value)))} sx={{ width: 120 }} />
            {children}
          </Stack>
        </Stack>
      </CardContent>
    </Card>
  );
}

/** Carte d'une cible : contenu + indice / anecdote + XP + suppression + aperçu. */
function TargetCard({
  color,
  children,
  hint,
  fact,
  xp,
  onHint,
  onFact,
  onXp,
  onDelete,
  canDelete,
  issues,
  preview,
  index,
}: {
  color: string;
  children: ReactNode;
  hint: string;
  fact?: string;
  xp: number;
  onHint: (v: string) => void;
  onFact: (v: string | undefined) => void;
  onXp: (v: number) => void;
  onDelete: () => void;
  canDelete: boolean;
  issues: string[];
  preview: ReactNode;
  index: number;
}) {
  return (
    <Card sx={{ borderLeft: `6px solid ${color}` }}>
      <CardContent>
        <Stack spacing={2}>
          <Stack direction="row" spacing={2} alignItems="flex-start" flexWrap="wrap" useFlexGap>
            {children}
            <TextField type="number" label="XP" value={xp} onChange={(e) => onXp(num(e.target.value))} sx={{ width: 90 }} />
            <IconButton onClick={onDelete} disabled={!canDelete} aria-label="Retirer"><DeleteIcon /></IconButton>
          </Stack>
          {issues.length ? (
            <Alert severity="warning" data-testid={`lab-preview-${index}`}>{issues.join(' · ')}</Alert>
          ) : (
            <Alert severity="success" data-testid={`lab-preview-${index}`}>{preview}</Alert>
          )}
          <Stack direction="row" spacing={2}>
            <TextField fullWidth label="Indice" multiline value={hint} onChange={(e) => onHint(e.target.value)} />
            <TextField fullWidth label="Le saviez-vous ? (affiché après réussite)" multiline value={fact ?? ''} onChange={(e) => onFact(e.target.value || undefined)} />
          </Stack>
        </Stack>
      </CardContent>
    </Card>
  );
}

const nextId = (prefix: string, ids: string[]) => {
  let i = ids.length + 1;
  while (ids.includes(`${prefix}-${i}`)) i++;
  return `${prefix}-${i}`;
};

/* ------------------------------------------------------------------ */

export function StateChangesForm({ cfg, onChange }: { cfg: StateChangesConfig; onChange: (c: StateChangesConfig) => void }) {
  const set = useSetter(cfg, onChange);
  return (
    <>
      <CommonCard cfg={cfg} set={set}>
        <TextField type="number" label="Température min (°C)" value={cfg.minTemperature} onChange={(e) => set((c) => void (c.minTemperature = num(e.target.value)))} sx={{ width: 170 }} />
        <TextField type="number" label="Température max (°C)" value={cfg.maxTemperature} onChange={(e) => set((c) => void (c.maxTemperature = num(e.target.value)))} sx={{ width: 170 }} />
        <TextField type="number" label="Pas du thermostat (°C)" value={cfg.step} onChange={(e) => set((c) => void (c.step = num(e.target.value)))} sx={{ width: 170 }} />
      </CommonCard>
      <Typography variant="h6">Échantillons</Typography>
      {cfg.targets.map((t, i) => {
        const issues = matterIssues(t, cfg);
        const start = matterAt(t.start, t.melting, t.boiling).state;
        return (
          <TargetCard
            key={i}
            index={i}
            color={t.color ?? '#7dd3fc'}
            hint={t.hint}
            fact={t.fact}
            xp={t.xp}
            onHint={(v) => set((c) => void (c.targets[i]!.hint = v))}
            onFact={(v) => set((c) => void (c.targets[i]!.fact = v))}
            onXp={(v) => set((c) => void (c.targets[i]!.xp = v))}
            onDelete={() => set((c) => void c.targets.splice(i, 1))}
            canDelete={cfg.targets.length > 1}
            issues={issues}
            preview={<>Au départ {t.substance} est {STATE_LABEL[start]} à {t.start} °C ; l'élève doit l'amener à l'état {STATE_LABEL[t.goal]}.</>}
          >
            <TextField label="Substance (avec article)" value={t.substance} onChange={(e) => set((c) => void (c.targets[i]!.substance = e.target.value))} sx={{ width: 200 }} slotProps={{ htmlInput: { 'data-testid': `matter-substance-${i}` } }} />
            <TextField type="number" label="Fusion (°C)" value={t.melting} onChange={(e) => set((c) => void (c.targets[i]!.melting = num(e.target.value)))} sx={{ width: 120 }} />
            <TextField type="number" label="Ébullition (°C)" value={t.boiling} onChange={(e) => set((c) => void (c.targets[i]!.boiling = num(e.target.value)))} sx={{ width: 130 }} />
            <TextField type="number" label="Départ (°C)" value={t.start} onChange={(e) => set((c) => void (c.targets[i]!.start = num(e.target.value)))} sx={{ width: 120 }} slotProps={{ htmlInput: { 'data-testid': `matter-start-${i}` } }} />
            <TextField select label="État visé" value={t.goal} onChange={(e) => set((c) => void (c.targets[i]!.goal = e.target.value as (typeof MATTER_STATES)[number]))} sx={{ width: 140 }}>
              {MATTER_STATES.map((s) => <MenuItem key={s} value={s}>{STATE_LABEL[s]}</MenuItem>)}
            </TextField>
          </TargetCard>
        );
      })}
      <Button
        startIcon={<AddIcon />}
        sx={{ alignSelf: 'flex-start' }}
        data-testid="add-lab-target"
        onClick={() =>
          set((c) =>
            void c.targets.push({ id: nextId('echantillon', c.targets.map((t) => t.id)), substance: "l'eau", melting: 0, boiling: 100, start: 20, goal: 'solide', hint: '', xp: 20 }),
          )
        }
      >
        Ajouter un échantillon
      </Button>
    </>
  );
}

/* ------------------------------------------------------------------ */

export function PeriodicTableForm({ cfg, onChange }: { cfg: PeriodicTableConfig; onChange: (c: PeriodicTableConfig) => void }) {
  const set = useSetter(cfg, onChange);
  return (
    <>
      <CommonCard cfg={cfg} set={set}>
        <FormControlLabel control={<Switch checked={cfg.showConfiguration} onChange={(e) => set((c) => void (c.showConfiguration = e.target.checked))} />} label="Afficher la répartition des électrons" />
        <TextField
          select
          label="Repères déjà placés"
          value={cfg.landmarks}
          slotProps={{ select: { multiple: true, renderValue: (v) => (v as string[]).join(', ') } }}
          onChange={(e) => set((c) => void (c.landmarks = e.target.value as unknown as string[]))}
          sx={{ width: 220 }}
        >
          {ELEMENTS.map((e) => <MenuItem key={e.symbol} value={e.symbol}>{e.z} · {e.name} ({e.symbol})</MenuItem>)}
        </TextField>
      </CommonCard>
      <Typography variant="h6">Éléments à ranger</Typography>
      {cfg.targets.map((t, i) => {
        const el = ELEMENTS.find((e) => e.symbol === t.symbol);
        const cell = periodicCell(t.symbol);
        const issues = [
          ...(cfg.landmarks.includes(t.symbol) ? [`${t.symbol} est déjà placé comme repère`] : []),
          ...(cfg.targets.findIndex((x) => x.symbol === t.symbol) !== i ? [`${t.symbol} est déjà dans la liste`] : []),
        ];
        return (
          <TargetCard
            key={i}
            index={i}
            color={el?.color ?? '#ccc'}
            hint={t.hint}
            fact={t.fact}
            xp={t.xp}
            onHint={(v) => set((c) => void (c.targets[i]!.hint = v))}
            onFact={(v) => set((c) => void (c.targets[i]!.fact = v))}
            onXp={(v) => set((c) => void (c.targets[i]!.xp = v))}
            onDelete={() => set((c) => void c.targets.splice(i, 1))}
            canDelete={cfg.targets.length > 1}
            issues={issues}
            preview={cell && <>Case attendue : ligne {cell.row}, colonne {cell.column}.</>}
          >
            <TextField select label="Élément" value={t.symbol} sx={{ width: 220 }} onChange={(e) => set((c) => void (c.targets[i]!.symbol = e.target.value))}>
              {ELEMENTS.map((e) => <MenuItem key={e.symbol} value={e.symbol}>{e.z} · {e.name} ({e.symbol})</MenuItem>)}
            </TextField>
          </TargetCard>
        );
      })}
      <Button
        startIcon={<AddIcon />}
        sx={{ alignSelf: 'flex-start' }}
        data-testid="add-lab-target"
        onClick={() =>
          set((c) => {
            const free = ELEMENTS.find((e) => !c.landmarks.includes(e.symbol) && !c.targets.some((t) => t.symbol === e.symbol));
            if (free) c.targets.push({ symbol: free.symbol, hint: '', xp: 15 });
          })
        }
      >
        Ajouter un élément
      </Button>
    </>
  );
}

/* ------------------------------------------------------------------ */

const ionLabel = (id: string) => {
  const ion = IONS.find((i) => i.id === id);
  return ion ? `${ion.formula} — ${ion.name}` : id;
};

export function IonTestsForm({ cfg, onChange }: { cfg: IonTestsConfig; onChange: (c: IonTestsConfig) => void }) {
  const set = useSetter(cfg, onChange);
  return (
    <>
      <CommonCard cfg={cfg} set={set}>
        <Stack direction="row" spacing={1} alignItems="center">
          <Typography variant="body2">Réactifs sur la paillasse :</Typography>
          {REAGENTS.map((r) => (
            <FormControlLabel
              key={r.id}
              label={r.name}
              control={
                <Checkbox
                  checked={cfg.reagents.includes(r.id)}
                  onChange={(e) => set((c) => void (c.reagents = e.target.checked ? [...c.reagents, r.id] : c.reagents.filter((x) => x !== r.id)))}
                />
              }
            />
          ))}
        </Stack>
      </CommonCard>
      <Typography variant="h6">Flacons</Typography>
      {cfg.targets.map((t, i) => (
        <TargetCard
          key={i}
          index={i}
          color={IONS.find((x) => x.id === t.ion)?.solution ?? '#94a3b8'}
          hint={t.hint}
          fact={t.fact}
          xp={t.xp}
          onHint={(v) => set((c) => void (c.targets[i]!.hint = v))}
          onFact={(v) => set((c) => void (c.targets[i]!.fact = v))}
          onXp={(v) => set((c) => void (c.targets[i]!.xp = v))}
          onDelete={() => set((c) => void c.targets.splice(i, 1))}
          canDelete={cfg.targets.length > 1}
          issues={ionTargetIssues(t, cfg.reagents)}
          preview={<>L'élève peut identifier {ionLabel(t.ion)} parmi {t.choices.length} propositions.</>}
        >
          <TextField label="Nom du flacon" value={t.label} onChange={(e) => set((c) => void (c.targets[i]!.label = e.target.value))} sx={{ width: 150 }} />
          <TextField select label="Ion présent" value={t.ion} onChange={(e) => set((c) => void (c.targets[i]!.ion = e.target.value))} sx={{ width: 220 }} slotProps={{ select: { SelectDisplayProps: { 'data-testid': `ion-target-${i}` } as object } }}>
            {IONS.map((x) => <MenuItem key={x.id} value={x.id}>{ionLabel(x.id)}</MenuItem>)}
          </TextField>
          <TextField
            select
            label="Propositions"
            value={t.choices}
            slotProps={{ select: { multiple: true, renderValue: (v) => (v as string[]).map((id) => IONS.find((x) => x.id === id)?.formula ?? id).join(', ') } }}
            onChange={(e) => set((c) => void (c.targets[i]!.choices = e.target.value as unknown as string[]))}
            sx={{ width: 220 }}
          >
            {IONS.map((x) => <MenuItem key={x.id} value={x.id}>{ionLabel(x.id)}</MenuItem>)}
          </TextField>
        </TargetCard>
      ))}
      <Button
        startIcon={<AddIcon />}
        sx={{ alignSelf: 'flex-start' }}
        data-testid="add-lab-target"
        onClick={() =>
          set((c) =>
            void c.targets.push({
              id: nextId('flacon', c.targets.map((t) => t.id)),
              label: `Flacon ${String.fromCharCode(65 + c.targets.length)}`,
              ion: 'cuivre-ii',
              choices: ['cuivre-ii', 'fer-ii', 'fer-iii'],
              hint: '',
              xp: 20,
            }),
          )
        }
      >
        Ajouter un flacon
      </Button>
    </>
  );
}

/* ------------------------------------------------------------------ */

export function PhScaleForm({ cfg, onChange }: { cfg: PhScaleConfig; onChange: (c: PhScaleConfig) => void }) {
  const set = useSetter(cfg, onChange);
  return (
    <>
      <CommonCard cfg={cfg} set={set}>
        <TextField type="number" label="Tolérance de lecture (pH)" value={cfg.tolerance} onChange={(e) => set((c) => void (c.tolerance = num(e.target.value)))} sx={{ width: 190 }} helperText="0, 1 ou 2" />
      </CommonCard>
      <Typography variant="h6">Solutions</Typography>
      {cfg.targets.map((t, i) => (
        <TargetCard
          key={i}
          index={i}
          color={phColor(t.ph)}
          hint={t.hint}
          fact={t.fact}
          xp={t.xp}
          onHint={(v) => set((c) => void (c.targets[i]!.hint = v))}
          onFact={(v) => set((c) => void (c.targets[i]!.fact = v))}
          onXp={(v) => set((c) => void (c.targets[i]!.xp = v))}
          onDelete={() => set((c) => void c.targets.splice(i, 1))}
          canDelete={cfg.targets.length > 1}
          issues={phIssues(t)}
          preview={<>Solution {phNature(t.ph)} (pH {t.ph}).{t.question === 'dilution' ? ' Question supplémentaire sur la dilution.' : ''}</>}
        >
          <TextField label="Solution" value={t.solution} onChange={(e) => set((c) => void (c.targets[i]!.solution = e.target.value))} sx={{ width: 220 }} />
          <TextField type="number" label="pH" value={t.ph} onChange={(e) => set((c) => void (c.targets[i]!.ph = num(e.target.value)))} sx={{ width: 100 }} slotProps={{ htmlInput: { min: 0, max: 14, step: 0.5, 'data-testid': `ph-value-input-${i}` } }} />
          <TextField select label="Question" value={t.question} onChange={(e) => set((c) => void (c.targets[i]!.question = e.target.value as 'nature' | 'dilution'))} sx={{ width: 220 }}>
            <MenuItem value="nature">Acide, neutre ou basique</MenuItem>
            <MenuItem value="dilution">+ effet d'une dilution</MenuItem>
          </TextField>
        </TargetCard>
      ))}
      <Button
        startIcon={<AddIcon />}
        sx={{ alignSelf: 'flex-start' }}
        data-testid="add-lab-target"
        onClick={() => set((c) => void c.targets.push({ id: nextId('solution', c.targets.map((t) => t.id)), solution: 'Nouvelle solution', ph: 7, question: 'nature', hint: '', xp: 15 }))}
      >
        Ajouter une solution
      </Button>
    </>
  );
}
