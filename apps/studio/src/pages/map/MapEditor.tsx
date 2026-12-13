import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Alert, Box, Button, Card, CardContent, Chip, FormControlLabel, IconButton, MenuItem, Snackbar, Switch, TextField, ToggleButton, ToggleButtonGroup, Tooltip } from '@mui/material';
import SaveIcon from '@mui/icons-material/SaveRounded';
import UndoIcon from '@mui/icons-material/UndoRounded';
import ZoomInIcon from '@mui/icons-material/ZoomInRounded';
import ZoomOutIcon from '@mui/icons-material/ZoomOutRounded';
import DeleteIcon from '@mui/icons-material/DeleteOutlineRounded';
import { type ContentPack, type Interactable, type MapEdit, type MapObjectRole, type MapObjectView, type MapPropValue } from '@elementa/core';
import { Stack, Typography } from '../../components/layout';
import { api, ApiError, PACK_ID, type MapSummary, type MapView, type WorldInfo } from '../../api';
import { slugify } from '../ContentLibrary';
import { renderTiledMap } from './renderMap';
import { InteractableForm, KINDS } from './InteractableForm';

type Tool = 'select' | 'light' | 'zone' | 'object';
type Key = { role: MapObjectRole; name: string };
const keyOf = (o: Key) => `${o.role}:${o.name}`;
const COLORS: Record<MapObjectRole, string> = { spawn: '#7c3aed', zone: '#0ea5e9', light: '#f59e0b', interaction: '#ef4444' };
const ROLE_LABEL: Record<MapObjectRole, string> = { spawn: 'Point d’apparition', zone: 'Zone (pièce)', light: 'Lumière', interaction: 'Objet interactif' };

interface Drag {
  key: string;
  mode: 'move' | 'resize';
  startX: number;
  startY: number;
  orig: MapObjectView;
  moved: boolean;
}

/** Retouches à envoyer : objets créés ou modifiés (complets) et objets retirés. */
function diff(original: MapObjectView[], current: MapObjectView[]): MapEdit[] {
  const before = new Map(original.map((o) => [keyOf(o), o]));
  const now = new Map(current.map((o) => [keyOf(o), o]));
  const edits: MapEdit[] = [];
  for (const o of current) {
    const b = before.get(keyOf(o));
    const changedProps = Object.fromEntries(Object.entries(o.props).filter(([k, v]) => b?.props[k] !== v));
    if (!b || b.x !== o.x || b.y !== o.y || b.w !== o.w || b.h !== o.h || Object.keys(changedProps).length)
      edits.push({ role: o.role, name: o.name, x: o.x, y: o.y, ...(o.role === 'zone' || o.role === 'interaction' ? { w: o.w, h: o.h } : {}), ...(Object.keys(changedProps).length ? { props: changedProps } : {}) });
  }
  for (const o of original) if (!now.has(keyOf(o))) edits.push({ role: o.role, name: o.name, remove: true });
  return edits;
}

/**
 * Éditeur de carte : la carte telle qu'en jeu, avec ses points d'apparition (personnages, départ),
 * zones, lumières et objets interactifs, à déplacer et redimensionner à la souris.
 */
export function MapEditor({ mapId, variant, onRoute, onOpen }: { mapId?: string; variant?: string; onRoute: (path: string) => void; onOpen: (path: string) => void }) {
  const [pack, setPack] = useState<ContentPack | null>(null);
  const [maps, setMaps] = useState<MapSummary[] | null>(null);
  const [props, setProps] = useState<WorldInfo['props']>([]);
  const [view, setView] = useState<MapView | null>(null);
  const [base, setBase] = useState<string | null>(null);
  const [objects, setObjects] = useState<MapObjectView[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [tool, setTool] = useState<Tool>('select');
  const [zoom, setZoom] = useState(1);
  const [show, setShow] = useState<Record<MapObjectRole, boolean>>({ spawn: true, zone: true, light: true, interaction: true });
  const [draft, setDraft] = useState<{ it: Interactable; place?: { x: number; y: number } } | null>(null);
  const [issues, setIssues] = useState<string[]>([]);
  const [saved, setSaved] = useState<string | null>(null);
  const drag = useRef<Drag | null>(null);
  const svg = useRef<SVGSVGElement>(null);

  const summary = maps?.find((m) => m.id === mapId) ?? maps?.[0];
  const v = summary?.variants.find((x) => x.id === variant) ?? summary?.variants[0];
  const edits = useMemo(() => (view ? diff(view.objects, objects) : []), [view, objects]);
  const dirty = edits.length > 0;

  useEffect(() => {
    Promise.all([api.pack(PACK_ID), api.maps(PACK_ID), api.world(PACK_ID)]).then(([p, m, w]) => (setPack(p), setMaps(m), setProps(w.props))).catch((e) => setIssues([e.message]));
  }, []);
  const load = async () => {
    if (!summary || !v) return;
    const next = await api.mapView(PACK_ID, summary.id, v.id);
    setView(next);
    setObjects(next.objects);
    const canvas = await renderTiledMap(next.map);
    setBase(canvas.toDataURL());
    return next;
  };
  useEffect(() => {
    if (!summary || !v) return;
    setSelected(null);
    setDraft(null);
    setBase(null);
    // Zoom de départ : la carte tient dans ~1000 px de large.
    setZoom(Math.max(0.5, Math.min(3, Math.floor((1000 / (v.width * v.tile)) * 4) / 4)));
    load().catch((e) => setIssues([e.message]));
  }, [summary?.id, v?.id]);

  if (!pack || !maps || !summary || !v) return issues.length ? <Alert severity="error">{issues[0]}</Alert> : <Typography>Chargement…</Typography>;
  const W = v.width * v.tile;
  const H = v.height * v.tile;
  const t = v.tile;
  const sel = objects.find((o) => keyOf(o) === selected) ?? null;
  const linked = (name: string) => pack.interactables.find((i) => i.id === name && i.map === summary.id);

  const fail = (e: unknown) => setIssues(e instanceof ApiError && e.issues.length ? e.issues : [(e as Error).message]);
  const update = (key: string, patch: Partial<MapObjectView>) => setObjects((os) => os.map((o) => (keyOf(o) === key ? { ...o, ...patch, props: { ...o.props, ...patch.props } } : o)));
  const point = (e: { clientX: number; clientY: number }) => {
    const r = svg.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
  };
  const snap = (n: number, step: number, free: boolean) => (free ? Math.round(n * 10) / 10 : Math.round(n / step) * step);
  const unique = (base: string) => {
    let n = base;
    for (let i = 2; objects.some((o) => o.name === n); i++) n = `${base}-${i}`;
    return n;
  };

  const go = (mapIdNext: string, variantNext: string) => {
    if (dirty && !confirm('Abandonner les modifications non enregistrées de cette carte ?')) return;
    onRoute(`map/${mapIdNext}/${variantNext}`);
  };

  const saveMap = async () => {
    try {
      const r = await api.saveMap(PACK_ID, summary.id, v.id, edits);
      setIssues([]);
      setView((cur) => (cur ? { ...cur, objects: r.objects } : cur));
      setObjects(r.objects);
      setPack(await api.pack(PACK_ID));
      setSaved(`Carte enregistrée (${edits.length} modification${edits.length > 1 ? 's' : ''}) — pack v${r.packVersion}`);
      return true;
    } catch (e) {
      fail(e);
      return false;
    }
  };

  const saveInteractable = async (it: Interactable, place?: { x: number; y: number }) => {
    if (dirty && !(await saveMap())) return;
    const r = await api.saveInteractable(PACK_ID, it, place ? { variant: v.id, ...place } : undefined);
    setIssues([]);
    setDraft(null);
    setPack(await api.pack(PACK_ID));
    await load();
    setSelected(keyOf({ role: 'interaction', name: it.id }));
    setSaved(`${r.created ? 'Objet créé' : 'Objet enregistré'} : « ${it.label} » — pack v${r.packVersion}${r.created ? '. Placé aussi sur les autres styles de la carte : vérifiez sa position.' : ''}`);
  };

  /* ------------------------------ souris ------------------------------ */
  const onBackgroundDown = (e: ReactPointerEvent) => {
    const p = point(e);
    if (tool === 'select') return (setSelected(null), setDraft(null));
    if (tool === 'light') {
      const o: MapObjectView = { role: 'light', name: unique('lumiere'), x: snap(p.x, t / 4, e.altKey), y: snap(p.y, t / 4, e.altKey), w: 0, h: 0, props: { color: '#ffd9a0', radius: t * 5, intensity: 1 } };
      setObjects((os) => [...os, o]);
      setSelected(keyOf(o));
    }
    if (tool === 'zone') {
      const o: MapObjectView = { role: 'zone', name: unique('nouvelle-piece'), x: snap(p.x, t, false), y: snap(p.y, t, false), w: t * 6, h: t * 4, props: { title: 'Nouvelle pièce' } };
      o.x = Math.min(o.x, W - o.w);
      o.y = Math.min(o.y, H - o.h);
      setObjects((os) => [...os, o]);
      setSelected(keyOf(o));
    }
    if (tool === 'object') {
      setSelected(null);
      setDraft({ it: { id: '', map: summary.id, kind: 'sign', label: '', effects: [], opens: [], once: false }, place: p });
    }
    setTool('select');
  };
  const onObjectDown = (e: ReactPointerEvent, o: MapObjectView, mode: Drag['mode']) => {
    e.stopPropagation();
    setSelected(keyOf(o));
    setDraft(null);
    const p = point(e);
    drag.current = { key: keyOf(o), mode, startX: p.x, startY: p.y, orig: o, moved: false };
    try {
      svg.current?.setPointerCapture(e.pointerId);
    } catch {
      // Événement sans pointeur actif (synthétique) : le glisser marche sans capture.
    }
  };
  const onMove = (e: ReactPointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const p = point(e);
    const dx = p.x - d.startX;
    const dy = p.y - d.startY;
    if (!d.moved && Math.hypot(dx, dy) < 2) return;
    d.moved = true;
    const o = d.orig;
    const rect = o.role === 'zone' || o.role === 'interaction';
    const step = rect ? t : t / 4;
    if (d.mode === 'resize') {
      update(d.key, { w: Math.max(t / 2, Math.min(W - o.x, snap(o.w + dx, rect ? t / 2 : step, e.altKey))), h: Math.max(t / 2, Math.min(H - o.y, snap(o.h + dy, rect ? t / 2 : step, e.altKey))) });
    } else {
      const x = Math.max(0, Math.min(W - o.w, snap(o.x + dx, rect ? t / 2 : step, e.altKey)));
      const y = Math.max(0, Math.min(H - o.h, snap(o.y + dy, rect ? t / 2 : step, e.altKey)));
      update(d.key, { x, y });
    }
  };
  const onUp = () => (drag.current = null);

  /* ------------------------------ libellés ------------------------------ */
  const spawnLabel = (name: string) => {
    if (name === pack.manifest.start.spawn) return 'Départ de l’élève';
    const npc = pack.npcs.find((n) => n.spawn === name && n.map === summary.id);
    if (npc) return npc.name;
    const via = pack.interactables.find((i) => i.go?.map === summary.id && i.go.spawn === name);
    return via ? `Arrivée (${via.label})` : name;
  };
  const label = (o: MapObjectView) =>
    o.role === 'spawn' ? spawnLabel(o.name) : o.role === 'zone' ? String(o.props.title ?? o.name) : o.role === 'interaction' ? (linked(o.name)?.label ?? `${o.name} (sans objet)`) : o.name;
  const fs = 12 / zoom;

  /* ---------------------------- panneau latéral ---------------------------- */
  const isNewObj = (o: MapObjectView) => !view?.objects.some((x) => keyOf(x) === keyOf(o));
  const rename = (o: MapObjectView, name: string) => {
    const next = { ...o, name };
    setObjects((os) => os.map((x) => (keyOf(x) === keyOf(o) ? next : x)));
    setSelected(keyOf(next));
  };
  const remove = (o: MapObjectView) => {
    setObjects((os) => os.filter((x) => keyOf(x) !== keyOf(o)));
    setSelected(null);
  };
  const prop = (o: MapObjectView, name: string, value: MapPropValue) => update(keyOf(o), { props: { [name]: value } });

  const panel = () => {
    if (draft)
      return (
        <InteractableForm
          pack={pack}
          maps={maps}
          props={props}
          initial={draft.it}
          isNew
          onSave={(it) => saveInteractable(it, draft.place)}
        />
      );
    if (!sel)
      return (
        <Stack spacing={1}>
          <Typography variant="subtitle1" fontWeight={700}>Mode d'emploi</Typography>
          <Typography variant="body2">• Glisser un élément pour le déplacer ; le coin d'une zone ou d'un objet pour le redimensionner (Alt : sans aimantation).</Typography>
          <Typography variant="body2">• « + Lumière », « + Zone », « + Objet » puis cliquer sur la carte.</Typography>
          <Typography variant="body2">• Les personnages se créent dans « Monde » ; ici on choisit leur place exacte.</Typography>
          <Typography variant="body2">• Chaque style graphique a sa propre carte : placer les éléments sur chacune.</Typography>
        </Stack>
      );
    const o = sel;
    const it = o.role === 'interaction' ? linked(o.name) : undefined;
    return (
      <Stack spacing={1.5} data-testid="map-selection">
        <Stack direction="row" alignItems="center" spacing={1}>
          <Box sx={{ width: 12, height: 12, borderRadius: 6, bgcolor: COLORS[o.role] }} />
          <Typography variant="subtitle1" fontWeight={700} sx={{ flex: 1 }}>{label(o)}</Typography>
          <Chip size="small" label={ROLE_LABEL[o.role]} />
        </Stack>
        <Typography variant="body2" color="text.secondary">
          {o.name} — x {Math.round(o.x)}, y {Math.round(o.y)}
          {o.w ? ` — ${Math.round(o.w)} × ${Math.round(o.h)} px` : ''}
        </Typography>
        {o.role === 'spawn' && (() => {
          const npc = pack.npcs.find((n) => n.spawn === o.name && n.map === summary.id);
          return (
            <>
              {'facing' in o.props && (
                <TextField size="small" select label="Regard à l'arrivée" value={String(o.props.facing)} onChange={(e) => prop(o, 'facing', e.target.value)}>
                  {['down', 'up', 'left', 'right'].map((d) => <MenuItem key={d} value={d}>{{ down: 'Bas', up: 'Haut', left: 'Gauche', right: 'Droite' }[d]}</MenuItem>)}
                </TextField>
              )}
              {npc && <Button onClick={() => onOpen(`npc/${npc.id}`)}>Modifier {npc.name}</Button>}
            </>
          );
        })()}
        {o.role === 'zone' && (
          <TextField
            size="small"
            label="Nom de la pièce"
            value={String(o.props.title ?? '')}
            onChange={(e) => {
              prop(o, 'title', e.target.value);
              if (isNewObj(o) && e.target.value.trim()) rename({ ...o, props: { ...o.props, title: e.target.value } }, unique(slugify(e.target.value)));
            }}
            slotProps={{ htmlInput: { 'data-testid': 'zone-title' } }}
          />
        )}
        {o.role === 'light' && (
          <>
            <Stack direction="row" spacing={1}>
              <TextField size="small" type="color" label="Couleur" value={String(o.props.color ?? '#ffffff')} onChange={(e) => prop(o, 'color', e.target.value)} sx={{ width: 110 }} />
              <TextField size="small" type="number" label="Rayon (px)" value={Number(o.props.radius ?? 0)} onChange={(e) => prop(o, 'radius', Number(e.target.value))} sx={{ flex: 1 }} slotProps={{ htmlInput: { min: 8, step: 4, 'data-testid': 'light-radius' } }} />
              <TextField size="small" type="number" label="Intensité" value={Number(o.props.intensity ?? 1)} onChange={(e) => prop(o, 'intensity', Number(e.target.value))} sx={{ width: 100 }} slotProps={{ htmlInput: { min: 0.1, max: 3, step: 0.1 } }} />
            </Stack>
            {'flicker' in o.props && <FormControlLabel control={<Switch checked={!!o.props.flicker} onChange={(e) => prop(o, 'flicker', e.target.checked)} />} label="Vacille (flamme)" />}
          </>
        )}
        {o.role === 'interaction' && !it && (
          <Alert severity="info" action={<Button size="small" onClick={() => setDraft({ it: { id: o.name, map: summary.id, kind: 'door', label: KINDS.door.verb, effects: [], opens: [], once: false } })}>Créer l'objet</Button>}>
            Rectangle sans comportement (ancien repère de la carte).
          </Alert>
        )}
        {it && (
          <InteractableForm
            pack={pack}
            maps={maps}
            props={props}
            initial={it}
            isNew={false}
            onSave={(x) => saveInteractable(x)}
            onDelete={async () => {
              try {
                const r = await api.deleteInteractable(PACK_ID, it.id);
                setPack(await api.pack(PACK_ID));
                await load();
                setSelected(null);
                setSaved(`Objet supprimé — pack v${r.packVersion}`);
              } catch (e) {
                fail(e);
              }
            }}
          />
        )}
        {!it && (
          <Button color="error" startIcon={<DeleteIcon />} onClick={() => remove(o)} sx={{ alignSelf: 'flex-start' }} data-testid="map-remove">
            Retirer de la carte
          </Button>
        )}
      </Stack>
    );
  };

  /* ------------------------------ rendu ------------------------------ */
  const visible = objects.filter((o) => show[o.role]);
  const order: MapObjectRole[] = ['zone', 'light', 'interaction', 'spawn'];
  return (
    <Stack spacing={2}>
      <Stack direction="row" alignItems="center" spacing={2} flexWrap="wrap" useFlexGap>
        <Box sx={{ flex: '1 1 420px' }}>
          <Typography variant="h5" fontWeight={700}>Carte : placement</Typography>
          <Typography color="text.secondary">Personnages, zones, lumières et objets interactifs, à la souris. Chaque enregistrement est vérifié puis versionné.</Typography>
        </Box>
        <TextField size="small" select label="Carte" value={summary.id} onChange={(e) => go(e.target.value, 'classic')} sx={{ width: 220 }} slotProps={{ htmlInput: { 'data-testid': 'map-select' } }}>
          {maps.map((m) => <MenuItem key={m.id} value={m.id}>{m.title}</MenuItem>)}
        </TextField>
        <ToggleButtonGroup size="small" exclusive value={v.id} onChange={(_, val) => val && go(summary.id, val)}>
          {summary.variants.map((x) => <ToggleButton key={x.id} value={x.id} data-testid={`variant-${x.id}`}>{x.label}</ToggleButton>)}
        </ToggleButtonGroup>
        <Button startIcon={<UndoIcon />} disabled={!dirty} onClick={() => (setObjects(view?.objects ?? []), setSelected(null))}>Annuler</Button>
        <Button variant="contained" startIcon={<SaveIcon />} disabled={!dirty} onClick={saveMap} data-testid="save-map">
          Enregistrer la carte{dirty ? ` (${edits.length})` : ''}
        </Button>
      </Stack>
      {issues.length > 0 && <Alert severity="error" onClose={() => setIssues([])} data-testid="map-issues"><ul style={{ margin: 0, paddingLeft: 16 }}>{issues.map((i) => <li key={i}>{i}</li>)}</ul></Alert>}

      <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
        <ToggleButtonGroup size="small" exclusive value={tool} onChange={(_, val) => val && setTool(val)}>
          <ToggleButton value="select">Sélection</ToggleButton>
          <ToggleButton value="light" data-testid="tool-light">+ Lumière</ToggleButton>
          <ToggleButton value="zone" data-testid="tool-zone">+ Zone</ToggleButton>
          <ToggleButton value="object" data-testid="tool-object">+ Objet</ToggleButton>
        </ToggleButtonGroup>
        <Tooltip title="Zoom −"><IconButton onClick={() => setZoom((z) => Math.max(0.25, z - 0.25))}><ZoomOutIcon /></IconButton></Tooltip>
        <Typography variant="body2" sx={{ width: 44, textAlign: 'center' }}>{Math.round(zoom * 100)} %</Typography>
        <Tooltip title="Zoom +"><IconButton onClick={() => setZoom((z) => Math.min(4, z + 0.25))}><ZoomInIcon /></IconButton></Tooltip>
        {(Object.keys(show) as MapObjectRole[]).map((r) => (
          <Chip key={r} size="small" label={ROLE_LABEL[r]} onClick={() => setShow({ ...show, [r]: !show[r] })} variant={show[r] ? 'filled' : 'outlined'} sx={{ bgcolor: show[r] ? `${COLORS[r]}22` : undefined, borderColor: COLORS[r] }} />
        ))}
      </Stack>

      <Stack direction="row" spacing={2} alignItems="flex-start">
        <Box data-testid="map-scroll" sx={{ flex: 1, minWidth: 0, maxHeight: '72vh', overflow: 'auto', borderRadius: 2, border: '1px solid #e6e1f5', bgcolor: '#14101f' }}>
          <Box sx={{ position: 'relative', width: W * zoom, height: H * zoom, cursor: tool === 'select' ? 'default' : 'crosshair' }}>
            {base && <img src={base} alt="" width={W * zoom} height={H * zoom} style={{ position: 'absolute', inset: 0, imageRendering: 'pixelated' }} draggable={false} />}
            <svg
              ref={svg}
              data-testid="map-canvas"
              width={W * zoom}
              height={H * zoom}
              viewBox={`0 0 ${W} ${H}`}
              style={{ position: 'absolute', inset: 0, touchAction: 'none' }}
              onPointerMove={onMove}
              onPointerUp={onUp}
            >
              <rect x={0} y={0} width={W} height={H} fill="transparent" onPointerDown={onBackgroundDown} />
              {order.flatMap((role) =>
                visible
                  .filter((o) => o.role === role)
                  .map((o) => {
                    const k = keyOf(o);
                    const on = k === selected;
                    const c = COLORS[o.role];
                    const unlinked = o.role === 'interaction' && !linked(o.name);
                    if (o.role === 'zone' || o.role === 'interaction')
                      return (
                        <g key={k} data-testid={`obj-${o.role}-${o.name}`}>
                          <rect
                            x={o.x}
                            y={o.y}
                            width={o.w}
                            height={o.h}
                            fill={o.role === 'zone' ? `${c}14` : unlinked ? '#9ca3af33' : `${c}40`}
                            stroke={unlinked ? '#9ca3af' : c}
                            strokeWidth={(on ? 3 : 1.5) / zoom}
                            strokeDasharray={o.role === 'zone' ? `${6 / zoom} ${4 / zoom}` : undefined}
                            style={{ cursor: 'move', pointerEvents: o.role === 'zone' && !on ? 'stroke' : 'all' }}
                            onPointerDown={(e) => onObjectDown(e, o, 'move')}
                          />
                          {o.role === 'zone' && (
                            <rect x={o.x} y={o.y} width={Math.min(o.w, label(o).length * fs * 0.62 + 8 / zoom)} height={fs * 1.5} fill={`${c}cc`} style={{ cursor: 'move' }} onPointerDown={(e) => onObjectDown(e, o, 'move')} />
                          )}
                          <text x={o.x + 4 / zoom} y={o.role === 'zone' ? o.y + fs * 1.1 : o.y - 4 / zoom} fontSize={fs} fill="#fff" stroke={o.role === 'zone' ? 'none' : '#000'} strokeWidth={3 / zoom} paintOrder="stroke" style={{ pointerEvents: 'none', fontFamily: 'Inter, sans-serif' }}>
                            {label(o)}
                          </text>
                          {on && <rect x={o.x + o.w - 6 / zoom} y={o.y + o.h - 6 / zoom} width={12 / zoom} height={12 / zoom} fill="#fff" stroke={c} strokeWidth={2 / zoom} style={{ cursor: 'nwse-resize' }} onPointerDown={(e) => onObjectDown(e, o, 'resize')} data-testid="resize-handle" />}
                        </g>
                      );
                    if (o.role === 'light')
                      return (
                        <g key={k} data-testid={`obj-light-${o.name}`}>
                          <circle cx={o.x} cy={o.y} r={Number(o.props.radius ?? t * 3)} fill={String(o.props.color ?? '#fff')} fillOpacity={on ? 0.18 : 0.08} stroke={on ? c : 'none'} strokeWidth={1 / zoom} style={{ pointerEvents: 'none' }} />
                          <circle cx={o.x} cy={o.y} r={7 / zoom} fill={String(o.props.color ?? '#fff')} stroke={on ? '#fff' : '#000'} strokeWidth={2 / zoom} style={{ cursor: 'move' }} onPointerDown={(e) => onObjectDown(e, o, 'move')} />
                        </g>
                      );
                    const npc = pack.npcs.find((n) => n.spawn === o.name && n.map === summary.id);
                    return (
                      <g key={k} data-testid={`obj-spawn-${o.name}`}>
                        <circle cx={o.x} cy={o.y} r={(on ? 9 : 7) / zoom} fill={npc?.accent ?? (o.name === pack.manifest.start.spawn ? '#22c55e' : c)} stroke="#fff" strokeWidth={2 / zoom} style={{ cursor: 'move' }} onPointerDown={(e) => onObjectDown(e, o, 'move')} />
                        <text x={o.x + 10 / zoom} y={o.y + fs * 0.35} fontSize={fs} fontWeight={600} fill="#fff" stroke="#000" strokeWidth={3 / zoom} paintOrder="stroke" style={{ pointerEvents: 'none', fontFamily: 'Inter, sans-serif' }}>
                          {label(o)}
                        </text>
                      </g>
                    );
                  }),
              )}
              {draft?.place && <circle cx={draft.place.x} cy={draft.place.y} r={8 / zoom} fill="none" stroke={COLORS.interaction} strokeWidth={3 / zoom} strokeDasharray={`${3 / zoom} ${2 / zoom}`} />}
            </svg>
          </Box>
        </Box>
        <Card sx={{ width: 380, flexShrink: 0, maxHeight: '72vh', overflow: 'auto' }}>
          <CardContent>{panel()}</CardContent>
        </Card>
      </Stack>
      <Typography variant="body2" color="text.secondary">
        Fichier : <code>content/{view?.file}</code>. Les murs, sols et meubles se modifient dans Tiled ; les objets interactifs existent sur tous les styles de la carte (un rectangle par style).
      </Typography>
      <Snackbar open={!!saved} autoHideDuration={4000} onClose={() => setSaved(null)}>
        <Alert severity="success" variant="filled" data-testid="map-saved">{saved}</Alert>
      </Snackbar>
    </Stack>
  );
}
