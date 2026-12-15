/**
 * Fenêtres du mode Aventure : menu du joueur (sac, journal, carnet, apparence), station de travail
 * (recettes, analyses) et rencontre (phases, jauge, indices). Toutes les règles sont dans le core ;
 * ce composant affiche l'état de la session et appelle le store.
 */
import { useEffect, useState } from 'react';
import { CODEX_CATEGORIES, ITEM_CATEGORIES, RECIPE_KINDS, chapterStates, type GameSession, type ItemCategory } from '@elementa/core';
import { store, type MenuTab, type Panel } from '../state/store';
import { useStore } from '../state/useStore';
import { Portrait } from './Portrait';
import { characterAsset } from '../state/art';

const TABS: { id: MenuTab; label: string; key: string }[] = [
  { id: 'sac', label: 'Sac', key: 'I' },
  { id: 'journal', label: 'Journal', key: 'J' },
  { id: 'carnet', label: 'Carnet', key: 'C' },
  { id: 'apparence', label: 'Apparence', key: '' },
];

/** Raccourcis clavier du menu du joueur (I, J, C) : libres avec ZQSD et WASD. */
export const MENU_KEYS: Record<string, MenuTab> = { i: 'sac', j: 'journal', c: 'carnet' };

export function AdventurePanel() {
  const { session, panel } = useStore();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const p = store.get().panel;
      const tab = MENU_KEYS[e.key.toLowerCase()];
      if (tab && p?.kind === 'menu' && !e.repeat) {
        e.preventDefault();
        if (p.tab === tab) store.closePanel();
        else store.openPanel({ kind: 'menu', tab });
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        store.closePanel();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  if (!session || !panel) return null;
  return (
    <div className="modal-layer adventure-layer" data-testid="adventure-panel">
      <div className={`adventure-card glass adventure-${panel.kind}`} role="dialog" aria-modal="true">
        {panel.kind === 'menu' && <PlayerMenu session={session} tab={panel.tab} />}
        {panel.kind === 'station' && <Station session={session} panel={panel} />}
        {panel.kind === 'encounter' && <EncounterView session={session} panel={panel} />}
      </div>
    </div>
  );
}

function CloseButton() {
  return (
    <button className="adventure-close" aria-label="Fermer" data-testid="panel-close" onClick={() => store.closePanel()}>
      ✕
    </button>
  );
}

/* ------------------------------ menu du joueur ------------------------------ */

function PlayerMenu({ session, tab }: { session: GameSession; tab: MenuTab }) {
  return (
    <>
      <header className="adventure-head">
        <nav className="adventure-tabs" role="tablist">
          {TABS.map((t) => (
            <button key={t.id} role="tab" aria-selected={tab === t.id} data-testid={`tab-${t.id}`} className={tab === t.id ? 'active' : ''} onClick={() => store.openPanel({ kind: 'menu', tab: t.id })}>
              {t.label} {t.key && <kbd>{t.key}</kbd>}
            </button>
          ))}
        </nav>
        <CloseButton />
      </header>
      <div className="adventure-body">
        {tab === 'sac' && <Bag session={session} />}
        {tab === 'journal' && <Journal session={session} />}
        {tab === 'carnet' && <Codex session={session} />}
        {tab === 'apparence' && <Outfits session={session} />}
      </div>
    </>
  );
}

function Bag({ session }: { session: GameSession }) {
  const owned = Object.entries(session.state.inventory).filter(([id, n]) => n > 0 && session.pack.items[id]);
  const [selected, setSelected] = useState<string | null>(owned[0]?.[0] ?? null);
  if (!owned.length) return <p className="empty">Ton sac est vide. Les points de récolte brillent discrètement sur les cartes de l'aventure.</p>;
  const groups = new Map<ItemCategory, [string, number][]>();
  for (const entry of owned) {
    const cat = session.pack.items[entry[0]]!.category;
    groups.set(cat, [...(groups.get(cat) ?? []), entry]);
  }
  const item = selected ? session.pack.items[selected] : null;
  return (
    <div className="split">
      <div className="bag-grid" data-testid="bag">
        {[...groups].map(([cat, entries]) => (
          <section key={cat}>
            <h4>{ITEM_CATEGORIES[cat]}</h4>
            <div className="slots">
              {entries.map(([id, n]) => (
                <button key={id} className={`slot ${selected === id ? 'active' : ''}`} data-testid={`item-${id}`} title={session.pack.items[id]!.name} onClick={() => setSelected(id)}>
                  <span className="slot-icon">{session.pack.items[id]!.icon}</span>
                  {n > 1 && <span className="slot-count">{n}</span>}
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>
      {item && (
        <article className="detail" data-testid="item-detail">
          <h3>
            {item.icon} {item.name} <span className={`rarity rarity-${item.rarity}`}>{item.rarity}</span>
          </h3>
          <p>{item.description}</p>
          {item.science.length > 0 && (
            <ul className="science">
              {item.science.map((s) => (
                <li key={s}>🔬 {s}</li>
              ))}
            </ul>
          )}
          {item.fiction && <p className="fiction">✨ Fiction : {item.fiction}</p>}
          {item.origin && <p className="note">Origine : {item.origin}</p>}
        </article>
      )}
    </div>
  );
}

const QUEST_CATEGORY: Record<string, string> = {
  main: 'Quêtes principales',
  side: 'Quêtes secondaires',
  character: 'Quêtes de personnage',
  exploration: 'Exploration',
  science: 'Défis scientifiques',
  crafting: 'Fabrication',
  collection: 'Collections',
  class: 'Quêtes de classe',
};

function Journal({ session }: { session: GameSession }) {
  const campaign = session.pack.campaign;
  const quests = Object.values(session.pack.quests).filter((q) => session.questStatus(q.id) !== 'inactive');
  const categories = [...new Set(quests.map((q) => q.category))];
  return (
    <div className="journal-v2" data-testid="journal">
      {campaign && (
        <section className="campaign">
          <h3>
            {campaign.title} <span className="note">· {campaign.level}</span>
          </h3>
          <ol className="chapters">
            {chapterStates(session, campaign).map((c) => (
              <li key={c.id} className={`chapter chapter-${c.state}`}>
                <span className="chapter-state">{{ locked: '🔒', available: '○', active: '◐', completed: '✔' }[c.state]}</span> {c.title}
              </li>
            ))}
          </ol>
          {campaign.ending && <p className="note">{campaign.ending}</p>}
        </section>
      )}
      {!quests.length && <p className="empty">Aucune quête en cours. Parle aux personnages ou consulte le tableau des missions.</p>}
      {categories.map((cat) => (
        <section key={cat}>
          <h4>{QUEST_CATEGORY[cat] ?? cat}</h4>
          {quests
            .filter((q) => q.category === cat)
            .map((q) => {
              const status = session.questStatus(q.id);
              const done = session.state.quests[q.id]?.completedObjectives ?? [];
              const current = session.currentObjective(q.id);
              return (
                <article key={q.id} className={`journal-quest ${status}`} data-testid={`journal-${q.id}`}>
                  <h3>
                    {q.title} <span className={`status status-${status}`}>{status === 'completed' ? 'Terminée' : 'En cours'}</span>
                  </h3>
                  <p>{q.summary}</p>
                  {q.context && status === 'active' && <p className="context">« {q.context} »</p>}
                  <ul>
                    {q.objectives
                      .filter((o) => done.includes(o.id) || o.id === current?.id)
                      .map((o) => (
                        <li key={o.id} className={done.includes(o.id) ? 'done' : 'current'}>
                          {done.includes(o.id) ? '✔' : '➜'} {o.description}
                          {o.id === current?.id && o.hint && <div className="hint">💡 {o.hint}</div>}
                        </li>
                      ))}
                  </ul>
                </article>
              );
            })}
        </section>
      ))}
    </div>
  );
}

const STATUS_LABEL = { valide: 'Validé par un enseignant', 'a-verifier': 'Contenu à faire vérifier par un enseignant', fiction: 'Fiction — univers d’ELEMENTA' } as const;

function Codex({ session }: { session: GameSession }) {
  const found = session.state.discoveries.map((id) => session.pack.codex[id]).filter((e) => !!e);
  const [selected, setSelected] = useState<string | null>(found.at(-1)?.id ?? null);
  const total = Object.keys(session.pack.codex).length;
  if (!found.length) return <p className="empty">Ton carnet est vide : observe, analyse et explore pour le remplir.</p>;
  const entry = selected ? session.pack.codex[selected] : null;
  const cats = [...new Set(found.map((e) => e.category))];
  return (
    <div className="split" data-testid="codex">
      <div className="codex-list">
        <p className="note">
          {found.length} / {total} fiches découvertes
        </p>
        {cats.map((cat) => (
          <section key={cat}>
            <h4>{CODEX_CATEGORIES[cat]}</h4>
            {found
              .filter((e) => e.category === cat)
              .map((e) => (
                <button key={e.id} className={`codex-entry ${selected === e.id ? 'active' : ''} ${e.status}`} data-testid={`codex-${e.id}`} onClick={() => setSelected(e.id)}>
                  {e.icon} {e.title}
                </button>
              ))}
          </section>
        ))}
      </div>
      {entry && (
        <article className="detail" data-testid="codex-detail">
          <h3>
            {entry.icon} {entry.title}
          </h3>
          <p className={`codex-status ${entry.status}`}>{STATUS_LABEL[entry.status]}</p>
          <p className="summary">{entry.summary}</p>
          <p>{entry.body}</p>
        </article>
      )}
    </div>
  );
}

function Outfits({ session }: { session: GameSession }) {
  const worn = session.state.cosmetics.outfit;
  const all = Object.values(session.pack.cosmetics);
  const options = [{ id: null, name: 'Tenue de l’académie', description: 'La tenue de tous les jours.', sprite: 'player' }, ...all];
  return (
    <div className="outfits" data-testid="outfits">
      {options.map((c) => {
        const unlocked = c.id === null || session.state.cosmetics.unlocked.includes(c.id);
        const available = !!characterAsset(c.sprite);
        return (
          <button
            key={c.id ?? 'defaut'}
            className={`outfit ${worn === c.id ? 'active' : ''}`}
            disabled={!unlocked || !available}
            data-testid={`outfit-${c.id ?? 'defaut'}`}
            onClick={() => {
              session.wear(c.id);
              store.save();
            }}
          >
            {unlocked ? <Portrait sprite={available ? c.sprite : 'player'} scale={4} /> : <div className="outfit-locked">?</div>}
            <strong>{unlocked ? c.name : 'Tenue à débloquer'}</strong>
            <small>{unlocked ? (available ? c.description : 'Disponible avec le style graphique LPC.') : 'Termine des quêtes pour la gagner.'}</small>
            {worn === c.id && <span className="worn">Portée</span>}
          </button>
        );
      })}
    </div>
  );
}

/* --------------------------------- station --------------------------------- */

function Station({ session, panel }: { session: GameSession; panel: Extract<Panel, { kind: 'station' }> }) {
  const recipes = Object.values(session.pack.recipes).filter((r) => r.station === panel.station);
  const title = session.pack.interactables.find((i) => i.station === panel.station)?.label.replace(/^Utiliser (le |la |l’|l')?/i, '') ?? panel.station;
  const name = (id: string) => session.pack.items[id]?.name ?? id;
  return (
    <>
      <header className="adventure-head">
        <h2>⚗️ {title.charAt(0).toUpperCase() + title.slice(1)}</h2>
        <CloseButton />
      </header>
      {panel.result && (
        <div className={`result ${panel.result.ok ? 'ok' : 'ko'}`} data-testid="station-result" role="status">
          <strong>{panel.result.ok ? `✔ ${session.pack.recipes[panel.result.recipe]?.name}` : '✘ Pas encore'}</strong>
          <p>{panel.result.text}</p>
          {panel.result.ok && session.pack.recipes[panel.result.recipe]?.safety && <p className="safety">⚠ {session.pack.recipes[panel.result.recipe]!.safety}</p>}
        </div>
      )}
      <div className="adventure-body recipes" data-testid="recipes">
        {recipes.map((r) => {
          const times = session.state.recipes[r.id] ?? 0;
          const check = session.canCraft(r);
          const finished = r.once && times > 0;
          return (
            <article key={r.id} className={`recipe ${finished ? 'finished' : ''}`} data-testid={`recipe-${r.id}`}>
              <div className="recipe-head">
                <span className="kind">{RECIPE_KINDS[r.kind]}</span>
                <h3>{r.name}</h3>
              </div>
              <p>{r.description}</p>
              <ul className="needs">
                {r.inputs.map((i) => (
                  <li key={i.item} className={session.count(i.item) >= i.count ? 'have' : 'miss'}>
                    {session.pack.items[i.item]?.icon} {name(i.item)} ×{i.count} <small>({session.count(i.item)}){i.keep ? ' — conservé' : ''}</small>
                  </li>
                ))}
                {r.tools.map((t) => (
                  <li key={t} className={session.count(t) ? 'have' : 'miss'}>
                    🛠 {name(t)}
                  </li>
                ))}
                {r.activity && <li className="activity">🔬 Atelier : {session.pack.minigames[r.activity.minigame]?.title}</li>}
              </ul>
              {finished ? (
                <p className="done">✔ Réalisé</p>
              ) : (
                <>
                  {!check.ok && <p className="missing">Il manque : {check.missing.join(' ; ')}</p>}
                  <button className="btn primary" disabled={!check.ok} data-testid={`craft-${r.id}`} onClick={() => store.craftRecipe(r.id)}>
                    {r.activity ? 'Analyser' : 'Réaliser'}
                  </button>
                </>
              )}
            </article>
          );
        })}
      </div>
    </>
  );
}

/* -------------------------------- rencontre -------------------------------- */

function EncounterView({ session, panel }: { session: GameSession; panel: Extract<Panel, { kind: 'encounter' }> }) {
  const enc = session.pack.encounters[panel.encounter];
  const [hint, setHint] = useState(false);
  const progress = enc ? session.encounterProgress(enc.id) : null;
  useEffect(() => setHint(false), [progress?.phase]);
  if (!enc || !progress) return null;
  const phase = enc.phases[progress.phase];
  const total = enc.phases.length;
  // Jauge : elle baisse à chaque phase réussie, remonte un peu à chaque erreur (sans rien faire perdre).
  const gauge = progress.done ? 0 : Math.min(100, Math.round(((total - progress.phase) / total) * 85 + progress.mistakes * 5));
  return (
    <>
      <header className="adventure-head">
        <h2>⚠️ {enc.title}</h2>
        <CloseButton />
      </header>
      <div className="gauge" data-testid="encounter-gauge">
        <span>{enc.gauge}</span>
        <div className="gauge-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={gauge}>
          <div className="gauge-fill" style={{ width: `${gauge}%` }} />
        </div>
        <ol className="phases">
          {enc.phases.map((p, i) => (
            <li key={p.id} className={i < progress.phase || progress.done ? 'done' : i === progress.phase ? 'current' : ''} title={p.title} />
          ))}
        </ol>
      </div>
      <div className="adventure-body encounter-body">
        {progress.phase === 0 && !panel.feedback && !progress.done && <p className="intro">{enc.intro}</p>}
        {panel.feedback && (
          <div className={`result ${panel.feedback.ok ? 'ok' : 'ko'}`} data-testid="encounter-feedback" role="status">
            <p>{panel.feedback.text}</p>
            {!panel.feedback.ok && <p className="note">Erreurs : {progress.mistakes} — rien n’est perdu, réessaie.</p>}
          </div>
        )}
        {progress.done ? (
          <div className="outro" data-testid="encounter-done">
            <p>{enc.outro}</p>
            <button className="btn primary" onClick={() => store.closePanel()}>
              Continuer
            </button>
          </div>
        ) : (
          phase && (
            <section className="phase" data-testid={`phase-${phase.id}`}>
              <h3>
                Étape {progress.phase + 1} / {total} — {phase.title}
              </h3>
              <p>{phase.text}</p>
              {phase.solve.type === 'choice' && (
                <div className="options">
                  {phase.solve.options.map((o, i) => (
                    <button key={o.text} className="btn" data-testid={`option-${i}`} onClick={() => store.encounterChoose(i)}>
                      {o.text}
                    </button>
                  ))}
                </div>
              )}
              {phase.solve.type === 'item' && (
                <button className="btn primary" data-testid="use-item" onClick={() => store.encounterUseItem()}>
                  {session.pack.items[phase.solve.item]?.icon} {phase.solve.prompt} <small>({session.count(phase.solve.item)} dans le sac)</small>
                </button>
              )}
              {phase.solve.type === 'minigame' && (
                <button className="btn primary" data-testid="open-activity" onClick={() => store.encounterMinigame()}>
                  🔬 {phase.solve.prompt}
                </button>
              )}
              <button className="link-btn hint-toggle" onClick={() => setHint((h) => !h)}>
                {hint ? 'Masquer l’indice' : 'Besoin d’un indice ?'}
              </button>
              {hint && <p className="hint">💡 {phase.hint}</p>}
            </section>
          )
        )}
      </div>
    </>
  );
}
