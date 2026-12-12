import { Alert, Card, CardContent, FormControlLabel, MenuItem, Switch, TextField } from '@mui/material';
import { Stack, Typography } from '../components/layout';
import { DEFAULT_EXPERT, minigameTargets, type Badge, type ExpertSettings, type MinigameConfig } from '@elementa/core';

const TIMER_HELP: Record<ExpertSettings['timer']['mode'], string> = {
  none: 'Pas de chronomètre : seuls les essais et les indices comptent.',
  total: "Un temps pour toute l'épreuve ; un bonus récompense le temps restant.",
  'per-question': 'Un temps par question ; un bonus récompense chaque réponse rapide.',
};

/**
 * Réglages de l'épreuve expert d'un mini-jeu (commune à tous les types) : l'épreuve devient
 * disponible auprès de Dr Kelvin quand l'élève a réussi le mini-jeu en mode normal.
 */
export function ExpertForm({ cfg, onChange, badges }: { cfg: MinigameConfig; onChange: (c: MinigameConfig) => void; badges: Record<string, Badge> }) {
  const targets = minigameTargets(cfg).length;
  const ex = cfg.expert;
  const set = (fn: (e: ExpertSettings) => void) => {
    const next = structuredClone(cfg);
    fn(next.expert!);
    onChange(next);
  };
  const toggle = (on: boolean) => {
    const next = structuredClone(cfg);
    if (on) next.expert = { ...structuredClone(DEFAULT_EXPERT), questions: Math.min(DEFAULT_EXPERT.questions, targets) };
    else delete next.expert;
    onChange(next);
  };
  const int = (v: string) => Math.round(Number(v));

  return (
    <Card data-testid="expert-form">
      <CardContent>
        <Stack spacing={2}>
          <Stack direction="row" alignItems="center" justifyContent="space-between" flexWrap="wrap">
            <div>
              <Typography variant="h6">Épreuve expert</Typography>
              <Typography variant="body2" color="text.secondary">
                Rejouer pour s'entraîner : questions tirées au hasard, essais comptés, chronomètre, explications différées.
              </Typography>
            </div>
            <FormControlLabel control={<Switch checked={!!ex} onChange={(e) => toggle(e.target.checked)} slotProps={{ input: { 'aria-label': 'Activer l’épreuve expert', 'data-testid': 'expert-enabled' } as object }} />} label={ex ? 'Activée' : 'Désactivée'} />
          </Stack>
          {ex && (
            <>
              <Typography variant="subtitle2">Chronomètre</Typography>
              <Stack direction="row" spacing={2} flexWrap="wrap" useFlexGap>
                <TextField select label="Mode" value={ex.timer.mode} onChange={(e) => set((x) => void (x.timer.mode = e.target.value as ExpertSettings['timer']['mode']))} sx={{ width: 270 }} data-testid="expert-timer-mode">
                  <MenuItem value="none">Sans chronomètre</MenuItem>
                  <MenuItem value="total">Temps total de l'épreuve</MenuItem>
                  <MenuItem value="per-question">Temps par question</MenuItem>
                </TextField>
                {ex.timer.mode !== 'none' && (
                  <>
                    <TextField type="number" label="Durée (secondes)" value={ex.timer.seconds} onChange={(e) => set((x) => void (x.timer.seconds = int(e.target.value)))} slotProps={{ htmlInput: { min: 5, max: 3600, 'data-testid': 'expert-timer-seconds' } }} sx={{ width: 160 }} helperText="de 5 à 3600 s" />
                    <TextField select label="À la fin du temps" value={ex.timer.onTimeout} onChange={(e) => set((x) => void (x.timer.onTimeout = e.target.value as ExpertSettings['timer']['onTimeout']))} sx={{ width: 260 }}>
                      <MenuItem value="fail">La question est perdue</MenuItem>
                      <MenuItem value="measure">On continue (temps seulement mesuré)</MenuItem>
                    </TextField>
                  </>
                )}
              </Stack>
              <Typography variant="body2" color="text.secondary">{TIMER_HELP[ex.timer.mode]}</Typography>

              <Typography variant="subtitle2">Difficulté</Typography>
              <Stack direction="row" spacing={2} flexWrap="wrap" useFlexGap>
                <TextField type="number" label="Questions" value={ex.questions} onChange={(e) => set((x) => void (x.questions = int(e.target.value)))} slotProps={{ htmlInput: { min: 1, max: targets, 'data-testid': 'expert-questions' } }} sx={{ width: 120 }} helperText={`sur ${targets} cible(s)`} error={ex.questions > targets} />
                <FormControlLabel control={<Switch checked={ex.shuffle} onChange={(e) => set((x) => void (x.shuffle = e.target.checked))} />} label="Tirage au hasard" />
                <TextField select label="Essais par question" value={ex.attempts === null ? 'inf' : String(ex.attempts)} onChange={(e) => set((x) => void (x.attempts = e.target.value === 'inf' ? null : int(e.target.value)))} sx={{ width: 170 }} data-testid="expert-attempts">
                  {[1, 2, 3, 4, 5].map((n) => <MenuItem key={n} value={String(n)}>{n}</MenuItem>)}
                  <MenuItem value="inf">Illimités</MenuItem>
                </TextField>
                <TextField select label="Indices" value={ex.hints} onChange={(e) => set((x) => void (x.hints = e.target.value as ExpertSettings['hints']))} sx={{ width: 220 }}>
                  <MenuItem value="allowed">Autorisés</MenuItem>
                  <MenuItem value="penalty">Pénalisés (−25 pts)</MenuItem>
                  <MenuItem value="hidden">Masqués</MenuItem>
                </TextField>
                <TextField select label="Explications" value={ex.feedback} onChange={(e) => set((x) => void (x.feedback = e.target.value as ExpertSettings['feedback']))} sx={{ width: 260 }}>
                  <MenuItem value="deferred">Différées (après la question)</MenuItem>
                  <MenuItem value="immediate">Immédiates (à chaque erreur)</MenuItem>
                </TextField>
              </Stack>

              <Typography variant="subtitle2">Validation et récompense</Typography>
              <Stack direction="row" spacing={2} flexWrap="wrap" useFlexGap>
                <TextField type="number" label="Seuil de réussite (%)" value={ex.passPercent} onChange={(e) => set((x) => void (x.passPercent = int(e.target.value)))} slotProps={{ htmlInput: { min: 0, max: 100 } }} sx={{ width: 170 }} />
                <TextField type="number" label="XP (1re réussite)" value={ex.xp} onChange={(e) => set((x) => void (x.xp = int(e.target.value)))} slotProps={{ htmlInput: { min: 0 } }} sx={{ width: 150 }} />
                <TextField select label="Badge (1re réussite)" value={ex.badge ?? ''} onChange={(e) => set((x) => void (x.badge = e.target.value || undefined))} sx={{ width: 240 }}>
                  <MenuItem value="">Aucun</MenuItem>
                  {Object.values(badges).map((b) => <MenuItem key={b.id} value={b.id}>{b.name}</MenuItem>)}
                </TextField>
              </Stack>
              <Alert severity="info">
                Score : 100 pts par question réussie, −25 par essai supplémentaire{ex.hints === 'penalty' ? ', −25 si l’indice est affiché' : ''}
                {ex.timer.mode !== 'none' ? ', plus un bonus de rapidité' : ''}. Les essais suivants ne redonnent pas d'XP : l'élève vise son record (étoiles à 75 % et 90 %).
              </Alert>
            </>
          )}
        </Stack>
      </CardContent>
    </Card>
  );
}
