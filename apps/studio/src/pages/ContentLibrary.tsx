import { useEffect, useState } from 'react';
import {
  Alert, Box, Button, Card, CardActions, CardContent, Chip, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, TextField,
} from '@mui/material';
import { Stack, Typography } from '../components/layout';
import AddIcon from '@mui/icons-material/AddCircleOutlineRounded';
import type { ContentPack } from '@elementa/core';
import { api, ApiError, PACK_ID, type Template } from '../api';

export function slugify(s: string) {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || 'nouveau';
}

export function ContentLibrary({ onOpen }: { onOpen: (kind: 'dialogue' | 'minigame', id: string) => void }) {
  const [pack, setPack] = useState<ContentPack | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const load = () => api.pack(PACK_ID).then(setPack).catch((e) => setError(e.message));
  useEffect(() => void load(), []);

  if (error) return <Alert severity="error">{error}</Alert>;
  if (!pack) return <Typography>Chargement…</Typography>;
  const m = pack.manifest;

  return (
    <Stack spacing={3}>
      <Stack direction="row" alignItems="flex-start" spacing={2}>
        <Box sx={{ flex: 1 }}>
          <Typography variant="h4">Contenus pédagogiques</Typography>
          <Typography color="text.secondary">
            Le contenu est séparé du moteur : chaque modification est validée puis enregistrée dans <code>content/packs/{m.id}</code> avec un nouveau numéro de version.
          </Typography>
        </Box>
        <Button variant="contained" startIcon={<AddIcon />} onClick={() => setCreating(true)} data-testid="create-from-template">
          Créer depuis un modèle
        </Button>
      </Stack>

      <Card sx={{ background: 'linear-gradient(120deg,#f1ecff,#e8fbff)' }}>
        <CardContent>
          <Stack direction="row" spacing={1} sx={{ mb: 1 }}>
            <Chip label={`v${m.version}`} color="primary" size="small" data-testid="pack-version" />
            <Chip label={m.level === 'college' ? 'Collège' : 'Lycée'} size="small" />
            <Chip label={`${pack.npcs.length} personnages`} size="small" variant="outlined" />
          </Stack>
          <Typography variant="h5">{m.title}</Typography>
          <Typography color="text.secondary">{m.description}</Typography>
        </CardContent>
      </Card>

      <Section title="Quêtes">
        {Object.values(pack.quests).map((q) => (
          <Card key={q.id} sx={{ flex: '1 1 420px' }}>
            <CardContent>
              <Stack direction="row" justifyContent="space-between"><Typography variant="h6">{q.title}</Typography><Chip size="small" label={`v${q.version}`} /></Stack>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>{q.summary}</Typography>
              <ol style={{ margin: 0, paddingLeft: 20 }}>
                {q.objectives.map((o) => <li key={o.id}><Typography variant="body2">{o.description}</Typography></li>)}
              </ol>
              <Stack direction="row" flexWrap="wrap" gap={0.5} sx={{ mt: 1.5 }}>
                {q.curriculum.map((c) => <Chip key={c} size="small" label={c} variant="outlined" color="secondary" />)}
              </Stack>
              <Typography variant="body2" sx={{ mt: 1 }}>Récompense : <strong>{q.rewards.xp} XP</strong>{q.rewards.badge && <> + badge « {pack.badges[q.rewards.badge]?.name} »</>}</Typography>
            </CardContent>
          </Card>
        ))}
      </Section>

      <Section title="Dialogues">
        {Object.values(pack.dialogues).map((d) => {
          const speakers = [...new Set(Object.values(d.nodes).map((n) => n.speaker))];
          return (
            <Card key={d.id} sx={{ flex: '1 1 280px' }} data-testid={`dialogue-card-${d.id}`}>
              <CardContent>
                <Stack direction="row" justifyContent="space-between"><Typography variant="subtitle1" fontWeight={650}>{d.title}</Typography><Chip size="small" label={`v${d.version}`} /></Stack>
                <Typography variant="body2" color="text.secondary">{Object.keys(d.nodes).length} répliques · {speakers.join(', ')}</Typography>
              </CardContent>
              <CardActions><Button onClick={() => onOpen('dialogue', d.id)} data-testid={`edit-dialogue-${d.id}`}>Ouvrir l'éditeur nodal</Button></CardActions>
            </Card>
          );
        })}
      </Section>

      <Section title="Mini-jeux">
        {Object.values(pack.minigames).map((g) => (
          <Card key={g.id} sx={{ flex: '1 1 280px' }}>
            <CardContent>
              <Stack direction="row" justifyContent="space-between"><Typography variant="subtitle1" fontWeight={650}>{g.title}</Typography><Chip size="small" label={`v${g.version}`} /></Stack>
              <Typography variant="body2" color="text.secondary">
                {g.type === 'atom-builder'
                  ? `Construction atomique · cibles : ${g.targets.map((t) => t.symbol).join(', ')}`
                  : `Équilibrage d'équations · ${g.targets.map((t) => t.label).join(', ')}`}
              </Typography>
            </CardContent>
            <CardActions><Button onClick={() => onOpen('minigame', g.id)} data-testid={`edit-minigame-${g.id}`}>Modifier les cibles</Button></CardActions>
          </Card>
        ))}
      </Section>

      <Section title="Personnages">
        {pack.npcs.map((n) => (
          <Card key={n.id} sx={{ flex: '1 1 220px', borderLeft: `4px solid ${n.accent}` }}>
            <CardContent>
              <Typography fontWeight={650}>{n.name}</Typography>
              <Typography variant="body2" color="text.secondary">{n.role}</Typography>
              <Typography variant="caption">Dialogue : {pack.dialogues[n.dialogue]?.title}</Typography>
            </CardContent>
          </Card>
        ))}
      </Section>

      {creating && (
        <TemplateDialog
          onClose={() => setCreating(false)}
          onCreated={(kind, id) => {
            setCreating(false);
            onOpen(kind, id);
          }}
        />
      )}
    </Stack>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Box>
      <Typography variant="h6" sx={{ mb: 1 }}>{title}</Typography>
      <Stack direction="row" flexWrap="wrap" gap={2}>{children}</Stack>
    </Box>
  );
}

function TemplateDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (kind: 'dialogue' | 'minigame', id: string) => void }) {
  const [templates, setTemplates] = useState<Template[]>([]);
  const [templateId, setTemplateId] = useState('');
  const [values, setValues] = useState<Record<string, string>>({});
  const [newId, setNewId] = useState('');
  const [issues, setIssues] = useState<string[]>([]);
  const template = templates.find((t) => t.id === templateId);

  useEffect(() => {
    api.templates().then((t) => {
      setTemplates(t);
      if (t[0]) pick(t[0]);
    });
  }, []);

  function pick(t: Template) {
    setTemplateId(t.id);
    setValues(Object.fromEntries(t.fields.map((f) => [f.key, f.default])));
    setNewId(slugify(t.fields.find((f) => f.key === 'titre')?.default ?? t.id));
  }

  const submit = async () => {
    try {
      const r = await api.fromTemplate(PACK_ID, templateId, newId, values);
      onCreated(r.kind as 'dialogue' | 'minigame', r.item.id);
    } catch (e) {
      setIssues(e instanceof ApiError && e.issues.length ? e.issues : [(e as Error).message]);
    }
  };

  return (
    <Dialog open onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Créer un contenu à partir d'un modèle</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <TextField select label="Modèle" value={templateId} onChange={(e) => pick(templates.find((t) => t.id === e.target.value)!)}>
            {templates.map((t) => <MenuItem key={t.id} value={t.id}>{t.title}</MenuItem>)}
          </TextField>
          {template && <Alert severity="info" icon={false}>{template.description}</Alert>}
          {template?.fields.map((f) => (
            <TextField
              key={f.key}
              label={f.label}
              value={values[f.key] ?? ''}
              multiline={f.default.length > 40}
              onChange={(e) => {
                setValues({ ...values, [f.key]: e.target.value });
                if (f.key === 'titre') setNewId(slugify(e.target.value));
              }}
              data-testid={`field-${f.key}`}
            />
          ))}
          <TextField label="Identifiant technique" value={newId} onChange={(e) => setNewId(slugify(e.target.value))} helperText="Généré automatiquement ; unique dans le pack." />
          {issues.length > 0 && <Alert severity="error"><ul style={{ margin: 0, paddingLeft: 16 }}>{issues.map((i) => <li key={i}>{i}</li>)}</ul></Alert>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Annuler</Button>
        <Button variant="contained" onClick={submit} disabled={!templateId || !newId} data-testid="template-submit">Créer</Button>
      </DialogActions>
    </Dialog>
  );
}
