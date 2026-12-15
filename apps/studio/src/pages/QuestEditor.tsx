import { useEffect, useState } from 'react';
import { Alert, Box, Button, Card, CardContent, IconButton, MenuItem, Snackbar, TextField, Tooltip } from '@mui/material';
import { Stack, Typography } from '../components/layout';
import ArrowBackIcon from '@mui/icons-material/ArrowBackRounded';
import SaveIcon from '@mui/icons-material/SaveRounded';
import AddIcon from '@mui/icons-material/AddRounded';
import DeleteIcon from '@mui/icons-material/DeleteOutlineRounded';
import UpIcon from '@mui/icons-material/ArrowUpwardRounded';
import LinkIcon from '@mui/icons-material/AltRouteRounded';
import { questSchema, wireQuestIntoDialogue, type ContentPack, type Objective, type Quest } from '@elementa/core';
import { api, ApiError, PACK_ID, type WorldInfo } from '../api';
import { slugify } from './ContentLibrary';
import { codexItems, encounterItems, itemItems, recipeItems } from './RuleEditors';
import { flash, takeFlash } from './flash';

type TriggerKind = 'dialogue' | NonNullable<Objective['trigger']>['kind'];
const TRIGGERS: Record<TriggerKind, string> = {
  dialogue: 'Validé par un dialogue (effet « Valider un objectif »)',
  talk: 'Parler à un personnage',
  minigame: 'Réussir un mini-jeu',
  zone: 'Entrer dans une pièce',
  flag: 'Obtenir un drapeau',
  item: 'Posséder un objet',
  craft: 'Réaliser une recette',
  discover: 'Découvrir une fiche du carnet',
  encounter: 'Réussir une rencontre',
};

/** Création / modification d'une quête : objectifs séquentiels, déclencheurs, repères, récompenses. */
export function QuestEditor({ questId, onBack, onOpen }: { questId: string; onBack: () => void; onOpen: (path: string) => void }) {
  const isNew = questId === 'new';
  const [pack, setPack] = useState<ContentPack | null>(null);
  const [world, setWorld] = useState<WorldInfo | null>(null);
  const [q, setQ] = useState<Quest | null>(null);
  const [issues, setIssues] = useState<string[]>([]);
  const [saved, setSaved] = useState<string | null>(() => takeFlash());
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    Promise.all([api.pack(PACK_ID), api.world(PACK_ID)]).then(([p, w]) => {
      setPack(p);
      setWorld(w);
      if (p.quests[questId]) setQ(structuredClone(p.quests[questId]));
      else if (isNew)
        setQ({ id: '', version: '1.0.0', title: '', summary: '', giver: p.npcs[0]?.id ?? '', category: 'main', curriculum: [], objectives: [{ id: 'etape-1', description: '' }], rewards: { xp: 50, items: [] } });
      else setIssues([`Quête « ${questId} » introuvable`]);
    });
  }, [questId, isNew]);

  if (!q || !pack || !world) return issues.length ? <Alert severity="error">{issues[0]}</Alert> : <Typography>Chargement…</Typography>;
  const update = (fn: (x: Quest) => void) => {
    const next = structuredClone(q);
    fn(next);
    setQ(next);
    setDirty(true);
  };
  const setObj = (i: number, fn: (o: Objective) => void) => update((x) => fn(x.objectives[i]!));

  const setTrigger = (i: number, kind: TriggerKind) =>
    setObj(i, (o) => {
      if (kind === 'dialogue') delete o.trigger;
      else if (kind === 'talk') o.trigger = { kind, npc: pack.npcs[0]?.id ?? '' };
      else if (kind === 'minigame') o.trigger = { kind, minigame: Object.keys(pack.minigames)[0] ?? '' };
      else if (kind === 'zone') o.trigger = { kind, zone: world.zones[0]?.id ?? '' };
      else if (kind === 'item') o.trigger = { kind, item: Object.keys(pack.items)[0] ?? '', count: 1 };
      else if (kind === 'craft') o.trigger = { kind, recipe: Object.keys(pack.recipes)[0] ?? '' };
      else if (kind === 'discover') o.trigger = { kind, entry: Object.keys(pack.codex)[0] ?? '' };
      else if (kind === 'encounter') o.trigger = { kind, encounter: Object.keys(pack.encounters)[0] ?? '' };
      else o.trigger = { kind, flag: 'nouveau-drapeau' };
    });

  const validate = (): Quest | null => {
    const r = questSchema.safeParse(q);
    if (!r.success) {
      setIssues(r.error.issues.map((i) => `${i.path.join('.')} : ${i.message}`));
      return null;
    }
    return r.data;
  };

  const save = async () => {
    const data = validate();
    if (!data) return;
    try {
      const r = await api.saveQuest(PACK_ID, data);
      setQ(r.quest);
      setIssues([]);
      setDirty(false);
      const msg = `Quête enregistrée — v${r.quest.version} (pack v${r.packVersion})`;
      if (isNew) return (flash(msg), onOpen(`quest/${r.quest.id}`));
      setSaved(msg);
      setPack(await api.pack(PACK_ID));
    } catch (e) {
      setIssues(e instanceof ApiError && e.issues.length ? e.issues : [(e as Error).message]);
    }
  };

  /** Ajoute au dialogue du donneur : proposition, rappel et rapport final (textes modifiables ensuite). */
  const wire = async () => {
    const giver = pack.npcs.find((n) => n.id === q.giver);
    const dialogue = giver ? pack.dialogues[giver.dialogue] : undefined;
    if (!giver || !dialogue) return setIssues(['Choisir d’abord la personne qui donne la quête']);
    try {
      const d = await api.saveDialogue(PACK_ID, wireQuestIntoDialogue(dialogue, q, giver.name));
      setIssues([]);
      setSaved(`Dialogue de ${giver.name} complété — v${d.version}`);
      setPack(await api.pack(PACK_ID));
    } catch (e) {
      setIssues(e instanceof ApiError && e.issues.length ? e.issues : [(e as Error).message]);
    }
  };

  const giver = pack.npcs.find((n) => n.id === q.giver);
  const started = Object.values(pack.dialogues).some((d) =>
    Object.values(d.nodes).some((n) => [...n.effects, ...n.choices.flatMap((c) => c.effects)].some((e) => e.type === 'startQuest' && e.quest === q.id)),
  );

  return (
    <Stack spacing={2} sx={{ maxWidth: 1040 }}>
      <Stack direction="row" alignItems="center" spacing={1}>
        <IconButton onClick={onBack} aria-label="Retour"><ArrowBackIcon /></IconButton>
        <Box sx={{ flex: 1 }}>
          <Typography variant="h5">{isNew ? 'Nouvelle quête' : q.title}</Typography>
          <Typography variant="body2" color="text.secondary">{isNew ? 'Les objectifs se suivent dans l’ordre.' : `Version ${q.version}`}</Typography>
        </Box>
        <Button variant="contained" startIcon={<SaveIcon />} onClick={save} data-testid="save-quest">Enregistrer</Button>
      </Stack>
      {issues.length > 0 && <Alert severity="error" data-testid="quest-issues"><ul style={{ margin: 0, paddingLeft: 16 }}>{issues.map((i) => <li key={i}>{i}</li>)}</ul></Alert>}

      {!isNew && !dirty && (
        <Alert
          severity={started ? 'success' : 'warning'}
          action={<Button color="inherit" startIcon={<LinkIcon />} onClick={wire} data-testid="wire-quest">{started ? 'Régénérer' : 'Brancher au dialogue'}</Button>}
        >
          {started
            ? `La quête est proposée dans un dialogue. « Régénérer » réécrit les répliques automatiques de ${giver?.name ?? 'son donneur'}.`
            : `Aucun dialogue ne démarre encore cette quête. « Brancher au dialogue » ajoute à ${giver?.name ?? 'son donneur'} la proposition, un rappel et le rapport final.`}
        </Alert>
      )}

      <Card>
        <CardContent>
          <Stack spacing={2}>
            <Stack direction="row" spacing={2} flexWrap="wrap" useFlexGap>
              <TextField
                label="Titre"
                value={q.title}
                onChange={(e) => update((x) => { x.title = e.target.value; if (isNew) x.id = slugify(e.target.value); })}
                sx={{ flex: '1 1 320px' }}
                slotProps={{ htmlInput: { 'data-testid': 'quest-title' } }}
              />
              <TextField label="Identifiant" value={q.id} disabled={!isNew} onChange={(e) => update((x) => void (x.id = e.target.value))} sx={{ width: 220 }} helperText="kebab-case, définitif" />
              <TextField select label="Donnée par" value={q.giver} onChange={(e) => update((x) => void (x.giver = e.target.value))} sx={{ width: 240 }} slotProps={{ htmlInput: { 'data-testid': 'quest-giver' } }}>
                {pack.npcs.map((n) => <MenuItem key={n.id} value={n.id}>{n.name}</MenuItem>)}
              </TextField>
            </Stack>
            <TextField label="Résumé (affiché dans le journal)" multiline minRows={2} value={q.summary} onChange={(e) => update((x) => void (x.summary = e.target.value))} slotProps={{ htmlInput: { 'data-testid': 'quest-summary' } }} />
            <TextField
              label="Notions du programme (une par ligne)"
              multiline
              minRows={2}
              value={q.curriculum.join('\n')}
              onChange={(e) => update((x) => void (x.curriculum = e.target.value.split('\n').map((l) => l.trim()).filter(Boolean)))}
            />
          </Stack>
        </CardContent>
      </Card>

      <Card>
        <CardContent>
          <Typography variant="h6" sx={{ mb: 1 }}>Objectifs</Typography>
          <Stack spacing={1.5}>
            {q.objectives.map((o, i) => {
              const kind: TriggerKind = o.trigger?.kind ?? 'dialogue';
              return (
                <Stack key={i} spacing={1.5} sx={{ p: 1.5, borderRadius: 2, bgcolor: '#f7f5fd' }} data-testid={`objective-${i}`}>
                  <Stack direction="row" spacing={1} alignItems="center">
                    <Typography variant="subtitle2" sx={{ width: 28 }}>{i + 1}.</Typography>
                    <TextField
                      size="small"
                      label="Ce que l'élève doit faire"
                      value={o.description}
                      onChange={(e) => setObj(i, (x) => { x.description = e.target.value; if (!pack.quests[q.id]?.objectives.some((y) => y.id === x.id)) x.id = slugify(e.target.value).slice(0, 32).replace(/-+$/, '') || `etape-${i + 1}`; })}
                      sx={{ flex: 1 }}
                      slotProps={{ htmlInput: { 'data-testid': `objective-${i}-description` } }}
                    />
                    <Tooltip title="Plus tôt"><span><IconButton size="small" disabled={i === 0} onClick={() => update((x) => void x.objectives.splice(i - 1, 0, x.objectives.splice(i, 1)[0]!))}><UpIcon fontSize="small" /></IconButton></span></Tooltip>
                    <Tooltip title="Retirer l'objectif"><span><IconButton size="small" disabled={q.objectives.length === 1} onClick={() => update((x) => void x.objectives.splice(i, 1))}><DeleteIcon fontSize="small" /></IconButton></span></Tooltip>
                  </Stack>
                  <Stack direction="row" spacing={1.5} flexWrap="wrap" useFlexGap sx={{ pl: 4.5 }}>
                    <TextField size="small" select label="Validé quand" value={kind} onChange={(e) => setTrigger(i, e.target.value as TriggerKind)} sx={{ width: 380 }} slotProps={{ htmlInput: { 'data-testid': `objective-${i}-trigger` } }}>
                      {Object.entries(TRIGGERS).map(([k, v]) => <MenuItem key={k} value={k}>{v}</MenuItem>)}
                    </TextField>
                    {o.trigger?.kind === 'talk' && (
                      <TextField size="small" select label="Personnage" value={o.trigger.npc} onChange={(e) => setObj(i, (x) => void (x.trigger = { kind: 'talk', npc: e.target.value }))} sx={{ width: 220 }}>
                        {pack.npcs.map((n) => <MenuItem key={n.id} value={n.id}>{n.name}</MenuItem>)}
                      </TextField>
                    )}
                    {o.trigger?.kind === 'minigame' && (
                      <TextField size="small" select label="Mini-jeu" value={o.trigger.minigame} onChange={(e) => setObj(i, (x) => void (x.trigger = { kind: 'minigame', minigame: e.target.value }))} sx={{ width: 300 }}>
                        {Object.values(pack.minigames).map((m) => <MenuItem key={m.id} value={m.id}>{m.title}</MenuItem>)}
                      </TextField>
                    )}
                    {o.trigger?.kind === 'zone' && (
                      <TextField size="small" select label="Pièce" value={o.trigger.zone} onChange={(e) => setObj(i, (x) => void (x.trigger = { kind: 'zone', zone: e.target.value }))} sx={{ width: 220 }}>
                        {world.zones.map((z) => <MenuItem key={z.id} value={z.id}>{z.title}</MenuItem>)}
                      </TextField>
                    )}
                    {o.trigger?.kind === 'flag' && (
                      <TextField size="small" label="Drapeau" value={o.trigger.flag} onChange={(e) => setObj(i, (x) => void (x.trigger = { kind: 'flag', flag: e.target.value }))} sx={{ width: 220 }} />
                    )}
                    {o.trigger?.kind === 'item' && (
                      <>
                        <TextField size="small" select label="Objet" value={o.trigger.item} onChange={(e) => setObj(i, (x) => void (x.trigger = { kind: 'item', item: e.target.value, count: o.trigger?.kind === 'item' ? o.trigger.count : 1 }))} sx={{ width: 220 }}>{itemItems(pack)}</TextField>
                        <TextField size="small" type="number" label="Nombre" value={o.trigger.count} onChange={(e) => setObj(i, (x) => void (x.trigger = { kind: 'item', item: o.trigger?.kind === 'item' ? o.trigger.item : '', count: Math.max(1, Math.round(Number(e.target.value))) }))} sx={{ width: 100 }} />
                      </>
                    )}
                    {o.trigger?.kind === 'craft' && (
                      <TextField size="small" select label="Recette" value={o.trigger.recipe} onChange={(e) => setObj(i, (x) => void (x.trigger = { kind: 'craft', recipe: e.target.value }))} sx={{ width: 220 }}>{recipeItems(pack)}</TextField>
                    )}
                    {o.trigger?.kind === 'discover' && (
                      <TextField size="small" select label="Fiche du carnet" value={o.trigger.entry} onChange={(e) => setObj(i, (x) => void (x.trigger = { kind: 'discover', entry: e.target.value }))} sx={{ width: 220 }}>{codexItems(pack)}</TextField>
                    )}
                    {o.trigger?.kind === 'encounter' && (
                      <TextField size="small" select label="Rencontre" value={o.trigger.encounter} onChange={(e) => setObj(i, (x) => void (x.trigger = { kind: 'encounter', encounter: e.target.value }))} sx={{ width: 220 }}>{encounterItems(pack)}</TextField>
                    )}
                    <TextField size="small" select label="Repère sur la carte" value={o.marker?.npc ?? ''} onChange={(e) => setObj(i, (x) => { if (e.target.value) x.marker = { npc: e.target.value }; else delete x.marker; })} sx={{ width: 220 }}>
                      <MenuItem value="">Aucun</MenuItem>
                      {pack.npcs.map((n) => <MenuItem key={n.id} value={n.id}>{n.name}</MenuItem>)}
                    </TextField>
                  </Stack>
                  <TextField size="small" label="Indice (facultatif)" value={o.hint ?? ''} onChange={(e) => setObj(i, (x) => { if (e.target.value) x.hint = e.target.value; else delete x.hint; })} sx={{ pl: 4.5 }} />
                </Stack>
              );
            })}
            <Button startIcon={<AddIcon />} onClick={() => update((x) => void x.objectives.push({ id: `etape-${x.objectives.length + 1}`, description: '' }))} sx={{ alignSelf: 'flex-start' }} data-testid="add-objective">
              Ajouter un objectif
            </Button>
          </Stack>
        </CardContent>
      </Card>

      <Card>
        <CardContent>
          <Typography variant="h6" sx={{ mb: 1 }}>Récompense</Typography>
          <Stack direction="row" spacing={2}>
            <TextField type="number" label="XP" value={q.rewards.xp} onChange={(e) => update((x) => void (x.rewards.xp = Math.max(0, Math.round(Number(e.target.value)))))} sx={{ width: 140 }} />
            <TextField select label="Badge" value={q.rewards.badge ?? ''} onChange={(e) => update((x) => { if (e.target.value) x.rewards.badge = e.target.value; else delete x.rewards.badge; })} sx={{ width: 280 }}>
              <MenuItem value="">Aucun</MenuItem>
              {Object.values(pack.badges).map((b) => <MenuItem key={b.id} value={b.id}>{b.name}</MenuItem>)}
            </TextField>
          </Stack>
        </CardContent>
      </Card>
      <Snackbar open={!!saved} autoHideDuration={3500} onClose={() => setSaved(null)}>
        <Alert severity="success" variant="filled" data-testid="quest-saved">{saved}</Alert>
      </Snackbar>
    </Stack>
  );
}
