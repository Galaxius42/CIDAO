import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Background, Controls, EdgeChangeset, Handle, MarkerType, MiniMap, Position, ReactFlow,
  type Connection, type Edge, type Node, type NodeChangeset, type NodeProps,
} from '@xyflow/react';
import {
  Alert, Box, Button, Chip, Divider, IconButton, MenuItem, Paper, Snackbar, TextField, Tooltip,
} from '@mui/material';
import { Stack, Typography } from '../components/layout';
import ArrowBackIcon from '@mui/icons-material/ArrowBackRounded';
import SaveIcon from '@mui/icons-material/SaveRounded';
import AddIcon from '@mui/icons-material/AddRounded';
import DeleteIcon from '@mui/icons-material/DeleteOutlineRounded';
import { dialogueSchema, type ContentPack, type Dialogue, type DialogueNode, type Effect } from '@elementa/core';
import { api, ApiError, PACK_ID } from '../api';
import { ConditionEditor, EffectsEditor, describeCondition } from './RuleEditors';

type LineData = { id: string; node: DialogueNode; entry: boolean; accent: string };
type LineNode = Node<LineData, 'line'>;

const MOODS: Record<DialogueNode['mood'], string> = { neutral: '🙂 neutre', happy: '😄 joyeux', thinking: '🤔 pensif', surprised: '😮 surpris' };

export function describeEffect(e: Effect, pack: ContentPack | null): string {
  switch (e.type) {
    case 'startQuest': return `▶ Démarre « ${pack?.quests[e.quest]?.title ?? e.quest} »`;
    case 'completeObjective': return `✔ Objectif « ${pack?.quests[e.quest]?.objectives.find((o) => o.id === e.objective)?.description.slice(0, 32) ?? e.objective}… »`;
    case 'giveXp': return `✦ +${e.amount} XP`;
    case 'setFlag': return `⚑ Drapeau ${e.flag}`;
    case 'openMinigame': return `⚛ Ouvre « ${pack?.minigames[e.minigame]?.title ?? e.minigame} »`;
    case 'giveBadge': return `🏅 Badge ${e.badge}`;
    case 'giveItem': return `🎒 +${e.count} ${pack?.items[e.item]?.name ?? e.item}`;
    case 'takeItem': return `🎒 −${e.count} ${pack?.items[e.item]?.name ?? e.item}`;
    case 'discover': return `📖 Carnet : ${pack?.codex[e.entry]?.title ?? e.entry}`;
    case 'unlockCosmetic': return `👕 Tenue ${pack?.cosmetics[e.cosmetic]?.name ?? e.cosmetic}`;
    case 'openStation': return `🧪 Station ${e.station}`;
    case 'startEncounter': return `⚠ Rencontre « ${pack?.encounters[e.encounter]?.title ?? e.encounter} »`;
  }
}

function LineNodeView({ data, selected }: NodeProps<LineNode>) {
  const { node, entry, accent } = data;
  return (
    <Paper
      elevation={selected ? 8 : 1}
      sx={{ width: 260, borderRadius: 2, border: `2px solid ${selected ? '#6d4bc8' : '#e4ddf6'}`, overflow: 'visible', bgcolor: 'white' }}
    >
      <Handle type="target" position={Position.Top} style={{ background: '#6d4bc8', width: 10, height: 10 }} />
      <Box sx={{ px: 1.5, py: 0.75, bgcolor: accent, color: 'white', borderRadius: '6px 6px 0 0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Typography variant="subtitle2" fontWeight={700}>{node.speaker}</Typography>
        <Typography variant="caption" sx={{ opacity: 0.85 }}>{data.id}</Typography>
      </Box>
      <Box sx={{ p: 1.25 }}>
        {entry && <Chip size="small" color="success" label="Point d'entrée" sx={{ mb: 0.75 }} />}
        <Typography variant="body2" sx={{ display: '-webkit-box', WebkitLineClamp: 4, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{node.text}</Typography>
        {node.effects.length > 0 && (
          <Stack direction="row" flexWrap="wrap" gap={0.5} sx={{ mt: 1 }}>
            {node.effects.map((e, i) => <Chip key={i} size="small" variant="outlined" color="secondary" label={e.type} />)}
          </Stack>
        )}
      </Box>
      {node.choices.length > 0 && (
        <Box sx={{ borderTop: '1px solid #eee' }}>
          {node.choices.map((c, i) => (
            <Box key={i} sx={{ position: 'relative', px: 1.25, py: 0.6, borderTop: i ? '1px dashed #eee' : 0, bgcolor: '#faf8ff' }}>
              <Typography variant="caption" sx={{ display: 'block', pr: 1.5 }}>➜ {c.text}</Typography>
              <Handle id={`choice-${i}`} type="source" position={Position.Right} style={{ background: '#0ea5b7', width: 10, height: 10 }} />
            </Box>
          ))}
        </Box>
      )}
      {node.choices.length === 0 && <Handle id="next" type="source" position={Position.Bottom} style={{ background: '#6d4bc8', width: 10, height: 10 }} />}
    </Paper>
  );
}

const nodeTypes = { line: LineNodeView };

function buildEdges(d: Dialogue): Edge[] {
  const edges: Edge[] = [];
  for (const [id, n] of Object.entries(d.nodes)) {
    if (n.next) edges.push({ id: `${id}->next`, source: id, sourceHandle: 'next', target: n.next, markerEnd: { type: MarkerType.ArrowClosed }, style: { strokeWidth: 2 } });
    n.choices.forEach((c, i) => {
      if (c.next)
        edges.push({
          id: `${id}->choice-${i}`, source: id, sourceHandle: `choice-${i}`, target: c.next, animated: true,
          label: c.text.length > 22 ? `${c.text.slice(0, 22)}…` : c.text, markerEnd: { type: MarkerType.ArrowClosed }, style: { stroke: '#0ea5b7', strokeWidth: 2 },
          labelStyle: { fontSize: 11 }, labelBgStyle: { fill: '#e8fbff' },
        });
    });
  }
  return edges;
}

export function DialogueEditor({ dialogueId, onBack }: { dialogueId: string; onBack: () => void }) {
  const [pack, setPack] = useState<ContentPack | null>(null);
  const [dialogue, setDialogue] = useState<Dialogue | null>(null);
  const [nodes, setNodes] = useState<LineNode[]>([]);
  const [edges, setEdges] = useState<Edge[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [issues, setIssues] = useState<string[]>([]);
  const [saved, setSaved] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    api.pack(PACK_ID).then((p) => {
      setPack(p);
      const d = p.dialogues[dialogueId];
      if (!d) return setIssues([`Dialogue « ${dialogueId} » introuvable`]);
      setDialogue(structuredClone(d));
    });
  }, [dialogueId]);

  const accent = useMemo(() => pack?.npcs.find((n) => n.dialogue === dialogueId)?.accent ?? '#6d4bc8', [pack, dialogueId]);

  // Synchronise les nœuds React Flow avec le modèle (en conservant positions, tailles et sélection).
  useEffect(() => {
    if (!dialogue) return;
    const entries = new Set(dialogue.entries.map((e) => e.node));
    setNodes((prev) => {
      const byId = new Map(prev.map((n) => [n.id, n]));
      return Object.entries(dialogue.nodes).map(([id, node], i) => {
        const old = byId.get(id);
        return {
          ...(old ?? {}),
          id,
          type: 'line' as const,
          position: old?.position ?? node.editor ?? { x: (i % 3) * 340, y: Math.floor(i / 3) * 260 },
          data: { id, node, entry: entries.has(id), accent },
        };
      });
    });
    setEdges((prev) => {
      const sel = new Set(prev.filter((e) => e.selected).map((e) => e.id));
      return buildEdges(dialogue).map((e) => ({ ...e, selected: sel.has(e.id) }));
    });
  }, [dialogue, accent]);

  const update = useCallback((fn: (d: Dialogue) => void) => {
    setDialogue((d) => {
      if (!d) return d;
      const next = structuredClone(d);
      fn(next);
      return next;
    });
    setDirty(true);
  }, []);

  const onNodesChange = useCallback((changes: NodeChangeset<LineNode>) => {
    setNodes((ns) => changes.applyTo(ns));
    for (const c of changes.toArray()) {
      if (c.type === 'select' && c.selected) setSelectedId(c.id);
      if (c.type === 'position' && c.dragging === false) setDirty(true);
    }
  }, []);

  const onEdgesChange = useCallback(
    (changeset: EdgeChangeset<Edge>) => {
      const changes = changeset.toArray();
      const removed = changes.filter((c) => c.type === 'remove').map((c) => c.id);
      if (removed.length)
        update((d) => {
          for (const id of removed) {
            const [src, handle] = id.split('->');
            const n = d.nodes[src!];
            if (!n) continue;
            if (handle === 'next') n.next = null;
            else n.choices[Number(handle!.replace('choice-', ''))]!.next = null;
          }
        });
      setEdges((es) => new EdgeChangeset<Edge>(changes.filter((c) => c.type !== 'remove')).applyTo(es));
    },
    [update],
  );

  const onConnect = useCallback(
    (c: Connection) => {
      if (!c.source || !c.target) return;
      update((d) => {
        const n = d.nodes[c.source]!;
        if (c.sourceHandle === 'next') n.next = c.target;
        else if (c.sourceHandle?.startsWith('choice-')) n.choices[Number(c.sourceHandle.slice(7))]!.next = c.target;
      });
    },
    [update],
  );

  const addNode = () => {
    if (!dialogue) return;
    let i = Object.keys(dialogue.nodes).length + 1;
    while (`replique-${i}` in dialogue.nodes) i++;
    const id = `replique-${i}`;
    const speaker = Object.values(dialogue.nodes)[0]?.speaker ?? 'Personnage';
    update((d) => {
      d.nodes[id] = { speaker, text: 'Nouvelle réplique…', mood: 'neutral', effects: [], next: null, choices: [], editor: { x: 0, y: 0 } };
    });
    setNodes((ns) => [...ns, { id, type: 'line', position: { x: 80, y: 80 }, data: { id, node: dialogue.nodes[id]!, entry: false, accent } } as LineNode]);
    setSelectedId(id);
  };

  const removeNode = (id: string) => {
    if (!dialogue) return;
    if (dialogue.entries.some((e) => e.node === id)) return setIssues(["Impossible de supprimer un point d'entrée."]);
    update((d) => {
      delete d.nodes[id];
      for (const n of Object.values(d.nodes)) {
        if (n.next === id) n.next = null;
        n.choices.forEach((c) => c.next === id && (c.next = null));
      }
    });
    setSelectedId(null);
  };

  const save = async () => {
    if (!dialogue) return;
    const positions = new Map(nodes.map((n) => [n.id, n.position]));
    const toSave: Dialogue = structuredClone(dialogue);
    for (const [id, n] of Object.entries(toSave.nodes)) {
      const p = positions.get(id);
      if (p) n.editor = { x: Math.round(p.x), y: Math.round(p.y) };
    }
    const local = dialogueSchema.safeParse(toSave);
    if (!local.success) return setIssues(local.error.issues.map((i) => `${i.path.join('.')} : ${i.message}`));
    try {
      const r = await api.saveDialogue(PACK_ID, toSave);
      setDialogue(r);
      setIssues([]);
      setDirty(false);
      setSaved(`Dialogue enregistré — version ${r.version}`);
    } catch (e) {
      setIssues(e instanceof ApiError && e.issues.length ? e.issues : [(e as Error).message]);
    }
  };

  if (!dialogue) return issues.length ? <Alert severity="error">{issues[0]}</Alert> : <Typography>Chargement…</Typography>;
  const sel = selectedId ? dialogue.nodes[selectedId] : undefined;
  const nodeIds = Object.keys(dialogue.nodes);

  return (
    <Stack spacing={2} sx={{ height: 'calc(100vh - 112px)' }}>
      <Stack direction="row" alignItems="center" spacing={1}>
        <IconButton onClick={onBack} aria-label="Retour"><ArrowBackIcon /></IconButton>
        <Box sx={{ flex: 1 }}>
          <Typography variant="h5">{dialogue.title}</Typography>
          <Typography variant="body2" color="text.secondary">
            Version {dialogue.version} · {nodeIds.length} répliques · glissez d'une poignée à une autre pour relier les répliques ; sélectionnez un lien et appuyez sur Suppr pour le retirer.
          </Typography>
        </Box>
        <Button startIcon={<AddIcon />} onClick={addNode} data-testid="add-node">Ajouter une réplique</Button>
        <Button variant="contained" startIcon={<SaveIcon />} onClick={save} disabled={!dirty} data-testid="save-dialogue">Enregistrer</Button>
      </Stack>
      {issues.length > 0 && (
        <Alert severity="error" onClose={() => setIssues([])} data-testid="editor-issues">
          <ul style={{ margin: 0, paddingLeft: 16 }}>{issues.map((i) => <li key={i}>{i}</li>)}</ul>
        </Alert>
      )}
      <Stack direction="row" spacing={2} sx={{ flex: 1, minHeight: 0 }}>
        <Paper variant="outlined" sx={{ flex: 1, minWidth: 0, overflow: 'hidden' }} data-testid="flow">
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            onPaneClick={() => setSelectedId(null)}
            fitView
            fitViewOptions={{ padding: 0.15 }}
            minZoom={0.2}
            deleteKeyCode={['Delete', 'Backspace']}
            proOptions={{ hideAttribution: false }}
          >
            <Background gap={24} color="#d9d2f0" />
            <Controls />
            <MiniMap pannable zoomable nodeColor={() => accent} />
          </ReactFlow>
        </Paper>
        <Paper variant="outlined" sx={{ width: 360, p: 2, overflowY: 'auto' }} data-testid="node-panel">
          {!sel || !selectedId ? (
            <Stack spacing={1.5}>
              <Typography variant="h6">Propriétés</Typography>
              <TextField label="Titre du dialogue" value={dialogue.title} onChange={(e) => update((d) => void (d.title = e.target.value))} />
              <Typography variant="subtitle2">Points d'entrée</Typography>
              <Typography variant="body2" color="text.secondary">Le premier dont la condition est remplie démarre le dialogue.</Typography>
              {dialogue.entries.map((e, i) => (
                <Stack key={i} spacing={1} sx={{ p: 1, borderRadius: 1, bgcolor: '#f3fbf6' }} data-testid={`entry-${i}`}>
                  <Stack direction="row" spacing={1} alignItems="center">
                    <Typography variant="caption" sx={{ flex: 1 }}>{i + 1}. si {describeCondition(e.when, pack)}</Typography>
                    <IconButton size="small" disabled={i === 0} onClick={() => update((d) => void d.entries.splice(i - 1, 0, d.entries.splice(i, 1)[0]!))} aria-label="Monter">↑</IconButton>
                    <IconButton size="small" disabled={dialogue.entries.length === 1} onClick={() => update((d) => void d.entries.splice(i, 1))} aria-label="Retirer le point d'entrée"><DeleteIcon fontSize="small" /></IconButton>
                  </Stack>
                  {pack && <ConditionEditor value={e.when} pack={pack} label="Condition" onChange={(c) => update((d) => { if (c) d.entries[i]!.when = c; else delete d.entries[i]!.when; })} />}
                  <TextField size="small" select label="Commence à" value={e.node} onChange={(ev) => update((d) => void (d.entries[i]!.node = ev.target.value))}>
                    {nodeIds.map((n) => <MenuItem key={n} value={n}>{n}</MenuItem>)}
                  </TextField>
                </Stack>
              ))}
              <Button size="small" startIcon={<AddIcon />} onClick={() => update((d) => void d.entries.unshift({ when: { type: 'flag', flag: 'nouveau-drapeau' }, node: nodeIds[0]! }))} data-testid="add-entry">
                Ajouter un point d'entrée
              </Button>
              <Divider />
              <Typography variant="body2" color="text.secondary">Sélectionnez une réplique dans le graphe pour la modifier.</Typography>
            </Stack>
          ) : (
            <Stack spacing={1.5}>
              <Stack direction="row" alignItems="center">
                <Typography variant="h6" sx={{ flex: 1 }}>Réplique « {selectedId} »</Typography>
                <Tooltip title="Supprimer la réplique"><IconButton onClick={() => removeNode(selectedId)}><DeleteIcon /></IconButton></Tooltip>
              </Stack>
              <TextField label="Personnage" value={sel.speaker} onChange={(e) => update((d) => void (d.nodes[selectedId]!.speaker = e.target.value))} />
              <TextField
                label="Texte"
                multiline
                minRows={4}
                value={sel.text}
                onChange={(e) => update((d) => void (d.nodes[selectedId]!.text = e.target.value))}
                data-testid="node-text"
                helperText={`${sel.text.length} caractères`}
              />
              <TextField select label="Expression du portrait" value={sel.mood} onChange={(e) => update((d) => void (d.nodes[selectedId]!.mood = e.target.value as DialogueNode['mood']))}>
                {Object.entries(MOODS).map(([k, v]) => <MenuItem key={k} value={k}>{v}</MenuItem>)}
              </TextField>
              {sel.choices.length === 0 && (
                <TextField select label="Réplique suivante" value={sel.next ?? ''} onChange={(e) => update((d) => void (d.nodes[selectedId]!.next = e.target.value || null))}>
                  <MenuItem value="">— fin du dialogue —</MenuItem>
                  {nodeIds.filter((n) => n !== selectedId).map((n) => <MenuItem key={n} value={n}>{n}</MenuItem>)}
                </TextField>
              )}
              <Typography variant="subtitle2">Choix proposés à l'élève</Typography>
              {sel.choices.map((c, i) => (
                <Stack key={i} spacing={1} sx={{ p: 1, borderRadius: 1, bgcolor: '#f7f5fd' }}>
                  <TextField size="small" label={`Choix ${i + 1}`} value={c.text} onChange={(e) => update((d) => void (d.nodes[selectedId]!.choices[i]!.text = e.target.value))} />
                  <Stack direction="row" spacing={1} alignItems="center">
                    <TextField size="small" select fullWidth label="Mène à" value={c.next ?? ''} onChange={(e) => update((d) => void (d.nodes[selectedId]!.choices[i]!.next = e.target.value || null))}>
                      <MenuItem value="">— fin du dialogue —</MenuItem>
                      {nodeIds.map((n) => <MenuItem key={n} value={n}>{n}</MenuItem>)}
                    </TextField>
                    <IconButton size="small" onClick={() => update((d) => void d.nodes[selectedId]!.choices.splice(i, 1))} aria-label="Retirer le choix"><DeleteIcon fontSize="small" /></IconButton>
                  </Stack>
                  {pack && <ConditionEditor value={c.when} pack={pack} label="Proposé si" onChange={(w) => update((d) => { const ch = d.nodes[selectedId]!.choices[i]!; if (w) ch.when = w; else delete ch.when; })} />}
                  {pack && <EffectsEditor effects={c.effects} pack={pack} onChange={(fx) => update((d) => void (d.nodes[selectedId]!.choices[i]!.effects = fx))} testId={`choice-effects-${i}`} />}
                </Stack>
              ))}
              <Button size="small" startIcon={<AddIcon />} onClick={() => update((d) => void d.nodes[selectedId]!.choices.push({ text: 'Nouveau choix', next: null, effects: [] }))}>
                Ajouter un choix
              </Button>
              <Typography variant="subtitle2">Effets quand la réplique s'affiche</Typography>
              {pack && <EffectsEditor effects={sel.effects} pack={pack} onChange={(fx) => update((d) => void (d.nodes[selectedId]!.effects = fx))} testId="node-effects" />}
            </Stack>
          )}
        </Paper>
      </Stack>
      <Snackbar open={!!saved} autoHideDuration={3500} onClose={() => setSaved(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}>
        <Alert severity="success" variant="filled" data-testid="save-ok">{saved}</Alert>
      </Snackbar>
    </Stack>
  );
}
