import { Button, IconButton, MenuItem, TextField, Tooltip } from '@mui/material';
import { Stack, Typography } from '../components/layout';
import AddIcon from '@mui/icons-material/AddRounded';
import DeleteIcon from '@mui/icons-material/DeleteOutlineRounded';
import type { Condition, ContentPack, Effect } from '@elementa/core';

/* Éditeurs « sans programmer » des effets de jeu et des conditions d'un dialogue. */

const EFFECT_LABEL: Record<Effect['type'], string> = {
  startQuest: 'Démarrer une quête',
  completeObjective: 'Valider un objectif',
  giveXp: 'Donner des XP',
  setFlag: 'Poser un drapeau',
  openMinigame: 'Ouvrir un mini-jeu',
  giveBadge: 'Donner un badge',
  giveItem: 'Donner un objet',
  takeItem: 'Retirer un objet',
  discover: 'Ajouter une fiche au carnet',
  unlockCosmetic: 'Débloquer une tenue',
  openStation: 'Ouvrir une station',
  startEncounter: 'Lancer une rencontre',
};

function defaultEffect(type: Effect['type'], pack: ContentPack): Effect {
  const quest = Object.values(pack.quests)[0];
  const minigame = Object.keys(pack.minigames)[0] ?? '';
  switch (type) {
    case 'startQuest': return { type, quest: quest?.id ?? '' };
    case 'completeObjective': return { type, quest: quest?.id ?? '', objective: quest?.objectives[0]?.id ?? '' };
    case 'giveXp': return { type, amount: 20 };
    case 'setFlag': return { type, flag: 'nouveau-drapeau' };
    case 'openMinigame': return { type, minigame };
    case 'giveBadge': return { type, badge: Object.keys(pack.badges)[0] ?? '' };
    case 'giveItem':
    case 'takeItem': return { type, item: Object.keys(pack.items)[0] ?? '', count: 1 };
    case 'discover': return { type, entry: Object.keys(pack.codex)[0] ?? '' };
    case 'unlockCosmetic': return { type, cosmetic: Object.keys(pack.cosmetics)[0] ?? '' };
    case 'openStation': return { type, station: stationIds(pack)[0] ?? '' };
    case 'startEncounter': return { type, encounter: Object.keys(pack.encounters)[0] ?? '' };
  }
}

/** Listes du mode Aventure (objets, fiches, recettes, rencontres, tenues, stations). */
export const itemItems = (pack: ContentPack) => Object.values(pack.items).map((x) => <MenuItem key={x.id} value={x.id}>{x.icon} {x.name}</MenuItem>);
export const codexItems = (pack: ContentPack) => Object.values(pack.codex).map((x) => <MenuItem key={x.id} value={x.id}>{x.icon} {x.title}</MenuItem>);
export const recipeItems = (pack: ContentPack) => Object.values(pack.recipes).map((x) => <MenuItem key={x.id} value={x.id}>{x.name}</MenuItem>);
export const encounterItems = (pack: ContentPack) => Object.values(pack.encounters).map((x) => <MenuItem key={x.id} value={x.id}>{x.title}</MenuItem>);
const cosmeticItems = (pack: ContentPack) => Object.values(pack.cosmetics).map((x) => <MenuItem key={x.id} value={x.id}>{x.name}</MenuItem>);
const stationIds = (pack: ContentPack) => [...new Set(Object.values(pack.recipes).map((r) => r.station))];
const countField = (count: number, onChange: (n: number) => void) => (
  <TextField size="small" type="number" label="Nombre" value={count} onChange={(ev) => onChange(Math.max(1, Math.round(Number(ev.target.value))))} />
);

const questItems = (pack: ContentPack) => Object.values(pack.quests).map((q) => <MenuItem key={q.id} value={q.id}>{q.title}</MenuItem>);
const objectiveItems = (pack: ContentPack, quest: string) =>
  (pack.quests[quest]?.objectives ?? []).map((o, i) => <MenuItem key={o.id} value={o.id}>{i + 1}. {o.description}</MenuItem>);
const minigameItems = (pack: ContentPack) => Object.values(pack.minigames).map((m) => <MenuItem key={m.id} value={m.id}>{m.title}</MenuItem>);

export function EffectsEditor({ effects, onChange, pack, testId }: { effects: Effect[]; onChange: (e: Effect[]) => void; pack: ContentPack; testId?: string }) {
  const set = (i: number, e: Effect) => onChange(effects.map((x, k) => (k === i ? e : x)));
  return (
    <Stack spacing={1} data-testid={testId}>
      {effects.map((e, i) => (
        <Stack key={i} direction="row" spacing={1} alignItems="flex-start" sx={{ p: 1, borderRadius: 1, bgcolor: '#f3f9fb' }}>
          <Stack spacing={1} sx={{ flex: 1 }}>
            <TextField size="small" select label="Effet" value={e.type} onChange={(ev) => set(i, defaultEffect(ev.target.value as Effect['type'], pack))}>
              {Object.entries(EFFECT_LABEL).map(([k, v]) => <MenuItem key={k} value={k}>{v}</MenuItem>)}
            </TextField>
            {(e.type === 'startQuest' || e.type === 'completeObjective') && (
              <TextField size="small" select label="Quête" value={e.quest} onChange={(ev) => set(i, e.type === 'startQuest' ? { ...e, quest: ev.target.value } : { ...e, quest: ev.target.value, objective: pack.quests[ev.target.value]?.objectives[0]?.id ?? '' })}>
                {questItems(pack)}
              </TextField>
            )}
            {e.type === 'completeObjective' && (
              <TextField size="small" select label="Objectif" value={e.objective} onChange={(ev) => set(i, { ...e, objective: ev.target.value })}>
                {objectiveItems(pack, e.quest)}
              </TextField>
            )}
            {e.type === 'giveXp' && <TextField size="small" type="number" label="XP" value={e.amount} onChange={(ev) => set(i, { ...e, amount: Math.max(1, Math.round(Number(ev.target.value))) })} />}
            {e.type === 'setFlag' && <TextField size="small" label="Drapeau (kebab-case)" value={e.flag} onChange={(ev) => set(i, { ...e, flag: ev.target.value })} />}
            {e.type === 'openMinigame' && (
              <>
                <TextField size="small" select label="Mini-jeu" value={e.minigame} onChange={(ev) => set(i, { ...e, minigame: ev.target.value })}>{minigameItems(pack)}</TextField>
                <TextField size="small" select label="Version" value={e.expert ? 'expert' : 'normal'} onChange={(ev) => set(i, { ...e, expert: ev.target.value === 'expert' || undefined })}>
                  <MenuItem value="normal">Normale</MenuItem>
                  <MenuItem value="expert">Épreuve expert</MenuItem>
                </TextField>
              </>
            )}
            {(e.type === 'giveItem' || e.type === 'takeItem') && (
              <>
                <TextField size="small" select label="Objet" value={e.item} onChange={(ev) => set(i, { ...e, item: ev.target.value })}>{itemItems(pack)}</TextField>
                {countField(e.count, (count) => set(i, { ...e, count }))}
              </>
            )}
            {e.type === 'discover' && <TextField size="small" select label="Fiche du carnet" value={e.entry} onChange={(ev) => set(i, { ...e, entry: ev.target.value })}>{codexItems(pack)}</TextField>}
            {e.type === 'unlockCosmetic' && <TextField size="small" select label="Tenue" value={e.cosmetic} onChange={(ev) => set(i, { ...e, cosmetic: ev.target.value })}>{cosmeticItems(pack)}</TextField>}
            {e.type === 'openStation' && (
              <TextField size="small" select label="Station" value={e.station} onChange={(ev) => set(i, { ...e, station: ev.target.value })}>
                {stationIds(pack).map((id) => <MenuItem key={id} value={id}>{id}</MenuItem>)}
              </TextField>
            )}
            {e.type === 'startEncounter' && <TextField size="small" select label="Rencontre" value={e.encounter} onChange={(ev) => set(i, { ...e, encounter: ev.target.value })}>{encounterItems(pack)}</TextField>}
            {e.type === 'giveBadge' && (
              <TextField size="small" select label="Badge" value={e.badge} onChange={(ev) => set(i, { ...e, badge: ev.target.value })}>
                {Object.values(pack.badges).map((b) => <MenuItem key={b.id} value={b.id}>{b.name}</MenuItem>)}
              </TextField>
            )}
          </Stack>
          <Tooltip title="Retirer l'effet"><IconButton size="small" onClick={() => onChange(effects.filter((_, k) => k !== i))}><DeleteIcon fontSize="small" /></IconButton></Tooltip>
        </Stack>
      ))}
      <Button size="small" startIcon={<AddIcon />} onClick={() => onChange([...effects, defaultEffect('startQuest', pack)])} sx={{ alignSelf: 'flex-start' }}>
        Ajouter un effet
      </Button>
    </Stack>
  );
}

type SimpleType = 'none' | 'questStatus' | 'objectiveCurrent' | 'objectiveDone' | 'flag' | 'minigameCompleted' | 'expertPassed' | 'hasItem' | 'discovered' | 'recipeDone' | 'encounterDone';
const CONDITION_LABEL: Record<SimpleType, string> = {
  none: 'Toujours',
  questStatus: 'État d’une quête',
  objectiveCurrent: 'Objectif en cours',
  objectiveDone: 'Objectif réussi',
  flag: 'Drapeau posé',
  minigameCompleted: 'Mini-jeu réussi',
  expertPassed: 'Épreuve expert réussie',
  hasItem: 'Possède un objet',
  discovered: 'Fiche du carnet découverte',
  recipeDone: 'Recette réalisée',
  encounterDone: 'Rencontre réussie',
};

function defaultCondition(type: SimpleType, pack: ContentPack): Condition | undefined {
  const quest = Object.values(pack.quests)[0];
  const minigame = Object.keys(pack.minigames)[0] ?? '';
  switch (type) {
    case 'none': return undefined;
    case 'questStatus': return { type, quest: quest?.id ?? '', status: 'active' };
    case 'objectiveCurrent':
    case 'objectiveDone': return { type, quest: quest?.id ?? '', objective: quest?.objectives[0]?.id ?? '' };
    case 'flag': return { type, flag: 'nouveau-drapeau' };
    case 'minigameCompleted':
    case 'expertPassed': return { type, minigame };
    case 'hasItem': return { type, item: Object.keys(pack.items)[0] ?? '' };
    case 'discovered': return { type, entry: Object.keys(pack.codex)[0] ?? '' };
    case 'recipeDone': return { type, recipe: Object.keys(pack.recipes)[0] ?? '' };
    case 'encounterDone': return { type, encounter: Object.keys(pack.encounters)[0] ?? '' };
  }
}

/**
 * Condition simple (une règle) ; les conditions combinées (« non », « toutes », « l'une de ») sont
 * affichées et conservées, et se modifient dans le JSON.
 */
export function ConditionEditor({ value, onChange, pack, label = 'Condition', testId }: { value: Condition | undefined; onChange: (c: Condition | undefined) => void; pack: ContentPack; label?: string; testId?: string }) {
  if (value && (value.type === 'not' || value.type === 'all' || value.type === 'any'))
    return (
      <Stack direction="row" spacing={1} alignItems="center">
        <Typography variant="body2" sx={{ flex: 1 }}>{label} : combinée ({value.type === 'not' ? 'non' : value.type === 'all' ? 'toutes' : 'l’une de'}), modifiable dans le JSON</Typography>
        <Button size="small" onClick={() => onChange(undefined)}>Remplacer</Button>
      </Stack>
    );
  const type: SimpleType = value?.type ?? 'none';
  return (
    <Stack spacing={1} data-testid={testId}>
      <TextField size="small" select label={label} value={type} onChange={(e) => onChange(defaultCondition(e.target.value as SimpleType, pack))}>
        {Object.entries(CONDITION_LABEL).map(([k, v]) => <MenuItem key={k} value={k}>{v}</MenuItem>)}
      </TextField>
      {value && (value.type === 'questStatus' || value.type === 'objectiveCurrent' || value.type === 'objectiveDone') && (
        <TextField size="small" select label="Quête" value={value.quest} onChange={(e) => onChange(value.type === 'questStatus' ? { ...value, quest: e.target.value } : { ...value, quest: e.target.value, objective: pack.quests[e.target.value]?.objectives[0]?.id ?? '' })}>
          {questItems(pack)}
        </TextField>
      )}
      {value?.type === 'questStatus' && (
        <TextField size="small" select label="État" value={value.status} onChange={(e) => onChange({ ...value, status: e.target.value as 'inactive' | 'active' | 'completed' })}>
          <MenuItem value="inactive">Pas encore commencée</MenuItem>
          <MenuItem value="active">En cours</MenuItem>
          <MenuItem value="completed">Terminée</MenuItem>
        </TextField>
      )}
      {value && (value.type === 'objectiveCurrent' || value.type === 'objectiveDone') && (
        <TextField size="small" select label="Objectif" value={value.objective} onChange={(e) => onChange({ ...value, objective: e.target.value })}>{objectiveItems(pack, value.quest)}</TextField>
      )}
      {value?.type === 'flag' && <TextField size="small" label="Drapeau" value={value.flag} onChange={(e) => onChange({ ...value, flag: e.target.value })} />}
      {value && (value.type === 'minigameCompleted' || value.type === 'expertPassed') && (
        <TextField size="small" select label="Mini-jeu" value={value.minigame} onChange={(e) => onChange({ ...value, minigame: e.target.value })}>{minigameItems(pack)}</TextField>
      )}
      {value?.type === 'hasItem' && (
        <>
          <TextField size="small" select label="Objet" value={value.item} onChange={(e) => onChange({ ...value, item: e.target.value })}>{itemItems(pack)}</TextField>
          {countField(value.count ?? 1, (count) => onChange({ ...value, count: count > 1 ? count : undefined }))}
        </>
      )}
      {value?.type === 'discovered' && <TextField size="small" select label="Fiche" value={value.entry} onChange={(e) => onChange({ ...value, entry: e.target.value })}>{codexItems(pack)}</TextField>}
      {value?.type === 'recipeDone' && <TextField size="small" select label="Recette" value={value.recipe} onChange={(e) => onChange({ ...value, recipe: e.target.value })}>{recipeItems(pack)}</TextField>}
      {value?.type === 'encounterDone' && <TextField size="small" select label="Rencontre" value={value.encounter} onChange={(e) => onChange({ ...value, encounter: e.target.value })}>{encounterItems(pack)}</TextField>}
    </Stack>
  );
}

/** Résumé lisible d'une condition (points d'entrée, choix). */
export function describeCondition(c: Condition | undefined, pack: ContentPack | null): string {
  if (!c) return 'toujours';
  const q = (id: string) => pack?.quests[id]?.title ?? id;
  const o = (qid: string, oid: string) => pack?.quests[qid]?.objectives.find((x) => x.id === oid)?.description ?? oid;
  switch (c.type) {
    case 'questStatus': return `« ${q(c.quest)} » ${c.status === 'inactive' ? 'pas commencée' : c.status === 'active' ? 'en cours' : 'terminée'}`;
    case 'objectiveCurrent': return `objectif en cours : ${o(c.quest, c.objective)}`;
    case 'objectiveDone': return `objectif réussi : ${o(c.quest, c.objective)}`;
    case 'flag': return `drapeau ${c.flag}`;
    case 'minigameCompleted': return `« ${pack?.minigames[c.minigame]?.title ?? c.minigame} » réussi`;
    case 'expertPassed': return `épreuve expert « ${pack?.minigames[c.minigame]?.title ?? c.minigame} » réussie`;
    case 'hasItem': return `possède ${c.count && c.count > 1 ? `${c.count} × ` : ''}${pack?.items[c.item]?.name ?? c.item}`;
    case 'discovered': return `fiche « ${pack?.codex[c.entry]?.title ?? c.entry} » découverte`;
    case 'recipeDone': return `recette « ${pack?.recipes[c.recipe]?.name ?? c.recipe} » réalisée`;
    case 'encounterDone': return `rencontre « ${pack?.encounters[c.encounter]?.title ?? c.encounter} » réussie`;
    case 'not': return `non (${describeCondition(c.condition, pack)})`;
    case 'all': return c.conditions.map((x) => describeCondition(x, pack)).join(' et ');
    case 'any': return c.conditions.map((x) => describeCondition(x, pack)).join(' ou ');
  }
}
