import { useEffect, useState } from 'react';
import { Alert, Box, Button, Card, CardActions, CardContent, Chip, IconButton, Snackbar, Tooltip } from '@mui/material';
import { Stack, Typography } from '../components/layout';
import AddIcon from '@mui/icons-material/AddCircleOutlineRounded';
import UpIcon from '@mui/icons-material/ArrowUpwardRounded';
import DownIcon from '@mui/icons-material/ArrowDownwardRounded';
import type { ContentPack } from '@elementa/core';
import { api, ApiError, PACK_ID, type WorldInfo } from '../api';
import { SpritePreview } from './SpritePreview';

/** Monde du jeu : personnages et quêtes (ordre de progression), sans toucher au JSON. */
export function WorldPage({ onOpen }: { onOpen: (path: string) => void }) {
  const [pack, setPack] = useState<ContentPack | null>(null);
  const [world, setWorld] = useState<WorldInfo | null>(null);
  const [issues, setIssues] = useState<string[]>([]);
  const [saved, setSaved] = useState<string | null>(null);

  const load = () => Promise.all([api.pack(PACK_ID), api.world(PACK_ID)]).then(([p, w]) => (setPack(p), setWorld(w))).catch((e) => setIssues([e.message]));
  useEffect(() => void load(), []);

  const run = async (fn: () => Promise<{ packVersion: string }>, ok: string) => {
    try {
      const r = await fn();
      setIssues([]);
      setSaved(`${ok} — pack v${r.packVersion}`);
      await load();
    } catch (e) {
      setIssues(e instanceof ApiError && e.issues.length ? e.issues : [(e as Error).message]);
    }
  };

  if (!pack || !world) return issues.length ? <Alert severity="error">{issues[0]}</Alert> : <Typography>Chargement…</Typography>;
  const questIds = pack.manifest.quests.map((f) => f.replace(/^.*\//, '').replace(/\.json$/, '')).filter((id) => id in pack.quests);
  const move = (i: number, d: number) => {
    const order = [...questIds];
    [order[i], order[i + d]] = [order[i + d]!, order[i]!];
    return run(() => api.reorderQuests(PACK_ID, order), 'Ordre des quêtes enregistré');
  };

  return (
    <Stack spacing={3}>
      <Box>
        <Typography variant="h4">Monde du jeu</Typography>
        <Typography color="text.secondary">Personnages et quêtes de l'académie. Chaque enregistrement est vérifié (références, cartes) puis versionné.</Typography>
      </Box>
      {issues.length > 0 && (
        <Alert severity="error" onClose={() => setIssues([])} data-testid="world-issues">
          <ul style={{ margin: 0, paddingLeft: 16 }}>{issues.map((i) => <li key={i}>{i}</li>)}</ul>
        </Alert>
      )}

      <Box>
        <Stack direction="row" alignItems="center" sx={{ mb: 1 }}>
          <Typography variant="h6" sx={{ flex: 1 }}>Personnages</Typography>
          <Button variant="contained" startIcon={<AddIcon />} onClick={() => onOpen('npc/new')} data-testid="new-npc">Nouveau personnage</Button>
        </Stack>
        <Stack direction="row" flexWrap="wrap" gap={2}>
          {pack.npcs.map((n) => {
            const quests = Object.values(pack.quests).filter((q) => q.giver === n.id);
            return (
              <Card key={n.id} sx={{ flex: '1 1 260px', maxWidth: 360, borderTop: `4px solid ${n.accent}` }} data-testid={`npc-card-${n.id}`}>
                <CardContent>
                  <Stack direction="row" spacing={1.5} alignItems="center">
                    <SpritePreview sprite={world.sprites.find((s) => s.id === n.sprite)} />
                    <Box sx={{ minWidth: 0 }}>
                      <Typography variant="subtitle1" fontWeight={700}>{n.name}</Typography>
                      <Typography variant="body2" color="text.secondary">{n.role}</Typography>
                    </Box>
                  </Stack>
                  <Stack direction="row" flexWrap="wrap" gap={0.5} sx={{ mt: 1 }}>
                    <Chip size="small" variant="outlined" label={`Dialogue : ${pack.dialogues[n.dialogue]?.title ?? n.dialogue}`} />
                    {quests.map((q) => <Chip key={q.id} size="small" color="secondary" variant="outlined" label={`Donne « ${q.title} »`} />)}
                  </Stack>
                </CardContent>
                <CardActions>
                  <Button onClick={() => onOpen(`npc/${n.id}`)} data-testid={`edit-npc-${n.id}`}>Modifier</Button>
                  <Button onClick={() => onOpen(`dialogue/${n.dialogue}`)}>Dialogue</Button>
                  <Box sx={{ flex: 1 }} />
                  <Button color="error" onClick={() => confirm(`Retirer ${n.name} du jeu ? Son dialogue est conservé.`) && run(() => api.deleteNpc(PACK_ID, n.id), `${n.name} retiré·e`)} data-testid={`delete-npc-${n.id}`}>
                    Retirer
                  </Button>
                </CardActions>
              </Card>
            );
          })}
        </Stack>
      </Box>

      <Box>
        <Stack direction="row" alignItems="center" sx={{ mb: 1 }}>
          <Box sx={{ flex: 1 }}>
            <Typography variant="h6">Quêtes</Typography>
            <Typography variant="body2" color="text.secondary">Dans l'ordre de progression : le jeu indique la prochaine quête dont les précédentes sont terminées.</Typography>
          </Box>
          <Button variant="contained" startIcon={<AddIcon />} onClick={() => onOpen('quest/new')} data-testid="new-quest">Nouvelle quête</Button>
        </Stack>
        <Stack spacing={1}>
          {questIds.map((id, i) => {
            const q = pack.quests[id]!;
            return (
              <Card key={id} data-testid={`quest-row-${id}`}>
                <CardContent sx={{ display: 'flex', alignItems: 'center', gap: 2, py: '12px !important' }}>
                  <Chip label={i + 1} color="primary" />
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography variant="subtitle1" fontWeight={650}>
                      {q.title} {id === pack.manifest.mainQuest && <Chip size="small" label="principale" sx={{ ml: 1 }} />}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      {q.objectives.length} objectif(s) · donnée par {pack.npcs.find((n) => n.id === q.giver)?.name ?? q.giver} · {q.rewards.xp} XP · v{q.version}
                    </Typography>
                  </Box>
                  <Tooltip title="Plus tôt"><span><IconButton disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Avancer ${q.title}`}><UpIcon /></IconButton></span></Tooltip>
                  <Tooltip title="Plus tard"><span><IconButton disabled={i === questIds.length - 1} onClick={() => move(i, 1)} aria-label={`Reculer ${q.title}`}><DownIcon /></IconButton></span></Tooltip>
                  <Button onClick={() => onOpen(`quest/${id}`)} data-testid={`edit-quest-${id}`}>Modifier</Button>
                  <Button color="error" disabled={id === pack.manifest.mainQuest} onClick={() => confirm(`Supprimer la quête « ${q.title} » ?`) && run(() => api.deleteQuest(PACK_ID, id), 'Quête supprimée')} data-testid={`delete-quest-${id}`}>
                    Supprimer
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </Stack>
      </Box>
      <Snackbar open={!!saved} autoHideDuration={3500} onClose={() => setSaved(null)}>
        <Alert severity="success" variant="filled" data-testid="world-saved">{saved}</Alert>
      </Snackbar>
    </Stack>
  );
}
