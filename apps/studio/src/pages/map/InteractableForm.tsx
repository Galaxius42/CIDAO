import { useEffect, useState } from 'react';
import { Alert, Button, Chip, FormControlLabel, MenuItem, Switch, TextField } from '@mui/material';
import SaveIcon from '@mui/icons-material/SaveRounded';
import DeleteIcon from '@mui/icons-material/DeleteOutlineRounded';
import { interactableSchema, type ContentPack, type Interactable } from '@elementa/core';
import { Stack, Typography } from '../../components/layout';
import { api, PACK_ID, type MapSummary, type WorldInfo } from '../../api';
import { ConditionEditor, EffectsEditor, encounterItems, itemItems } from '../RuleEditors';
import { slugify } from '../ContentLibrary';

export const KINDS: Record<Interactable['kind'], { label: string; verb: string; hint: string }> = {
  door: { label: 'Porte', verb: 'Ouvrir la porte', hint: 'Bloque le passage tant qu’elle est fermée ; peut mener à une autre carte.' },
  switch: { label: 'Interrupteur / levier', verb: 'Actionner', hint: 'Ouvre une ou plusieurs portes, pose un drapeau…' },
  sign: { label: 'Panneau / affiche', verb: 'Lire', hint: 'Affiche un texte (consigne, fiche de sécurité).' },
  object: { label: 'Objet', verb: 'Examiner', hint: 'Armoire, flacon… : texte, effets, dialogue.' },
  resource: { label: 'Point de récolte', verb: 'Récolter', hint: 'Donne un objet (outil éventuel) ; épuisé après usage sauf s’il se renouvelle.' },
  station: { label: 'Station de travail', verb: 'Utiliser la station', hint: 'Ouvre les recettes (analyses, fabrication) de cette station.' },
  encounter: { label: 'Rencontre', verb: 'Examiner', hint: 'Lance une rencontre-énigme (phases, indices, reprise).' },
};

/**
 * Formulaire d'un objet interactif (comportement) : type, invite, condition, texte, effets, portes
 * ouvertes, dialogue, passage vers une autre carte. Le rectangle se place sur la carte.
 */
export function InteractableForm({
  pack,
  maps,
  props,
  initial,
  isNew,
  onSave,
  onDelete,
}: {
  pack: ContentPack;
  maps: MapSummary[];
  props: WorldInfo['props'];
  initial: Interactable;
  isNew: boolean;
  onSave: (it: Interactable) => Promise<void>;
  onDelete?: () => Promise<void>;
}) {
  const [it, setIt] = useState<Interactable>(initial);
  const [idEdited, setIdEdited] = useState(false);
  const [issues, setIssues] = useState<string[]>([]);
  const [targetSpawns, setTargetSpawns] = useState<string[]>([]);
  useEffect(() => setIt(initial), [initial]);
  useEffect(() => {
    if (!it.go) return setTargetSpawns([]);
    // Carte classique, ou (région réservée au style LPC) celle du pack d'art.
    const spawns = (art: string) => api.mapView(PACK_ID, it.go!.map, art).then((v) => v.objects.filter((o) => o.role === 'spawn').map((o) => o.name));
    spawns('classic').catch(() => spawns('lpc')).then(setTargetSpawns).catch(() => setTargetSpawns([]));
  }, [it.go?.map]);

  const set = (patch: Partial<Interactable>) => setIt({ ...it, ...patch });
  const setLabel = (label: string) => set(isNew && !idEdited ? { label, id: slugify(label) } : { label });
  const doors = pack.interactables.filter((d) => d.kind === 'door' && d.id !== it.id);
  const save = async () => {
    const parsed = interactableSchema.safeParse(it);
    if (!parsed.success) return setIssues(parsed.error.issues.map((i) => `${i.path.join('.')} : ${i.message}`));
    setIssues([]);
    await onSave(parsed.data).catch((e: Error & { issues?: string[] }) => setIssues(e.issues?.length ? e.issues : [e.message]));
  };

  return (
    <Stack spacing={1.5} data-testid="interactable-form">
      <Stack direction="row" alignItems="center" spacing={1}>
        <Typography variant="subtitle1" fontWeight={700} sx={{ flex: 1 }}>{isNew ? 'Nouvel objet interactif' : it.label}</Typography>
        <Chip size="small" label={KINDS[it.kind].label} />
      </Stack>
      {issues.length > 0 && <Alert severity="error" data-testid="interactable-issues"><ul style={{ margin: 0, paddingLeft: 16 }}>{issues.map((i) => <li key={i}>{i}</li>)}</ul></Alert>}
      <TextField size="small" select label="Type" value={it.kind} onChange={(e) => set({ kind: e.target.value as Interactable['kind'] })} helperText={KINDS[it.kind].hint} slotProps={{ htmlInput: { 'data-testid': 'it-kind' } }}>
        {Object.entries(KINDS).map(([k, v]) => <MenuItem key={k} value={k}>{v.label}</MenuItem>)}
      </TextField>
      <TextField size="small" label="Invite (verbe affiché après « E : »)" value={it.label} onChange={(e) => setLabel(e.target.value)} placeholder={KINDS[it.kind].verb} slotProps={{ htmlInput: { 'data-testid': 'it-label', maxLength: 40 } }} />
      <TextField size="small" label="Identifiant" value={it.id} disabled={!isNew} onChange={(e) => (setIdEdited(true), set({ id: e.target.value }))} helperText={isNew ? 'kebab-case, définitif (nom du rectangle sur la carte)' : undefined} />
      <TextField size="small" label="Texte affiché à l'utilisation" value={it.text ?? ''} onChange={(e) => set({ text: e.target.value || undefined })} multiline minRows={2} slotProps={{ htmlInput: { 'data-testid': 'it-text', maxLength: 400 } }} />

      {it.kind === 'resource' && (
        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap data-testid="it-gather">
          <TextField size="small" select label="Objet récolté" value={it.gather?.item ?? ''} onChange={(e) => set({ gather: { count: 1, renew: false, ...it.gather, item: e.target.value } })} sx={{ minWidth: 200 }}>{itemItems(pack)}</TextField>
          <TextField size="small" type="number" label="Nombre" value={it.gather?.count ?? 1} onChange={(e) => it.gather && set({ gather: { ...it.gather, count: Math.max(1, Math.round(Number(e.target.value))) } })} sx={{ width: 90 }} />
          <TextField size="small" select label="Outil nécessaire" value={it.gather?.tool ?? ''} onChange={(e) => it.gather && set({ gather: { ...it.gather, tool: e.target.value || undefined } })} sx={{ minWidth: 180 }}>
            <MenuItem value="">Aucun</MenuItem>
            {itemItems(pack)}
          </TextField>
          <FormControlLabel control={<Switch checked={!!it.gather?.renew} onChange={(e) => it.gather && set({ gather: { ...it.gather, renew: e.target.checked } })} />} label="Se renouvelle" />
        </Stack>
      )}
      {it.kind === 'station' && (
        <TextField size="small" label="Identifiant de station (cité par les recettes)" value={it.station ?? ''} onChange={(e) => set({ station: e.target.value || undefined })} helperText={`Recettes : ${Object.values(pack.recipes).filter((r) => r.station === it.station).map((r) => r.name).join(', ') || 'aucune'}`} />
      )}
      {it.kind === 'encounter' && (
        <TextField size="small" select label="Rencontre lancée" value={it.encounter ?? ''} onChange={(e) => set({ encounter: e.target.value || undefined })}>{encounterItems(pack)}</TextField>
      )}

      <Typography variant="body2" fontWeight={600}>Quand peut-on l'utiliser ?</Typography>
      <ConditionEditor label="Utilisable si" value={it.when} onChange={(when) => set({ when })} pack={pack} />
      {it.when && <TextField size="small" label="Texte si pas encore utilisable" value={it.lockedText ?? ''} onChange={(e) => set({ lockedText: e.target.value || undefined })} placeholder="ex. La porte est fermée à clé." />}

      <Typography variant="body2" fontWeight={600}>Ce qui se passe</Typography>
      <EffectsEditor effects={it.effects} onChange={(effects) => set({ effects })} pack={pack} testId="it-effects" />
      {it.kind !== 'door' && (
        <TextField
          size="small"
          select
          label="Portes ouvertes"
          value={it.opens}
          onChange={(e) => set({ opens: typeof e.target.value === 'string' ? e.target.value.split(',') : (e.target.value as string[]) })}
          slotProps={{ select: { multiple: true } }}
          helperText={doors.length ? undefined : 'Aucune porte dans le pack'}
        >
          {doors.map((d) => <MenuItem key={d.id} value={d.id}>{d.label} ({d.id})</MenuItem>)}
        </TextField>
      )}
      <TextField size="small" select label="Dialogue lancé ensuite" value={it.dialogue ?? ''} onChange={(e) => set({ dialogue: e.target.value || undefined })}>
        <MenuItem value="">Aucun</MenuItem>
        {Object.values(pack.dialogues).map((d) => <MenuItem key={d.id} value={d.id}>{d.title}</MenuItem>)}
      </TextField>
      <Stack direction="row" spacing={1}>
        <TextField size="small" select label="Passage vers la carte" value={it.go?.map ?? ''} onChange={(e) => set({ go: e.target.value ? { map: e.target.value, spawn: '' } : undefined })} sx={{ flex: 1 }} slotProps={{ htmlInput: { 'data-testid': 'it-go-map' } }}>
          <MenuItem value="">Pas de passage</MenuItem>
          {maps.map((m) => <MenuItem key={m.id} value={m.id}>{m.title}</MenuItem>)}
        </TextField>
        {it.go && (
          <TextField size="small" select label="Point d'arrivée" value={it.go.spawn} onChange={(e) => set({ go: { ...it.go!, spawn: e.target.value } })} sx={{ flex: 1 }}>
            {targetSpawns.map((s) => <MenuItem key={s} value={s}>{s}</MenuItem>)}
          </TextField>
        )}
      </Stack>
      <TextField
        size="small"
        select
        label="Visuel sur la carte (facultatif)"
        value={it.asset ?? ''}
        onChange={(e) => set({ asset: e.target.value || undefined })}
        helperText={it.asset ? `Visible avec les styles : ${props.find((p) => p.id === it.asset)?.packs.join(', ') ?? '?'}` : it.kind === 'door' ? 'Par défaut : porte à panneaux animée' : 'Sans visuel : zone invisible (à poser sur un meuble ou une affiche du décor)'}
      >
        <MenuItem value="">{it.kind === 'door' ? 'Porte par défaut' : 'Aucun'}</MenuItem>
        {props.map((p) => <MenuItem key={p.id} value={p.id}>{p.description}</MenuItem>)}
      </TextField>
      <FormControlLabel control={<Switch checked={it.once} onChange={(e) => set({ once: e.target.checked })} />} label="Une seule fois (effets et texte au premier usage)" />
      {it.once && <TextField size="small" label="Texte les fois suivantes" value={it.doneText ?? ''} onChange={(e) => set({ doneText: e.target.value || undefined })} />}

      <Stack direction="row" spacing={1}>
        <Button variant="contained" startIcon={<SaveIcon />} onClick={save} data-testid="save-interactable">{isNew ? 'Créer l’objet' : 'Enregistrer l’objet'}</Button>
        {onDelete && <Button color="error" startIcon={<DeleteIcon />} onClick={() => confirm(`Supprimer « ${it.label} » et son rectangle sur toutes les cartes ?`) && onDelete()}>Supprimer</Button>}
      </Stack>
    </Stack>
  );
}
