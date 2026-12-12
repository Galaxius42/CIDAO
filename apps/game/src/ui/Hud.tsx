import { useEffect, useState } from 'react';
import { useStore } from '../state/useStore';
import { store } from '../state/store';
import { Portrait } from './Portrait';
import { TouchControls } from './TouchControls';
import { isTouchDevice } from '../state/touch';

const BADGE_ICONS: Record<string, string> = { atom: '⚛', scale: '⚖' };

export function Hud() {
  const { session, area, prompt, dialogue } = useStore();
  const [touch] = useState(isTouchDevice);
  const [areaVisible, setAreaVisible] = useState(false);

  useEffect(() => {
    if (!area) return;
    setAreaVisible(true);
    const t = setTimeout(() => setAreaVisible(false), 2600);
    return () => clearTimeout(t);
  }, [area]);

  if (!session) return null;
  const lvl = session.level;
  const questId = session.trackedQuest() ?? session.pack.manifest.mainQuest;
  const isMain = questId === session.pack.manifest.mainQuest;
  const quest = session.pack.quests[questId];
  const status = session.questStatus(questId);
  const objective = session.currentObjective(questId);
  const giver = session.pack.npcs.find((n) => n.id === quest?.giver);

  return (
    <div className={`hud ${touch ? 'touch' : ''}`} aria-live="polite">
      <section className="hud-player glass" data-testid="hud-player">
        <Portrait sprite="player" scale={3} accent="#f08a3c" />
        <div className="hud-player-info">
          <div className="hud-name">{session.state.player.name}</div>
          <div className="hud-level">
            <span className="level-badge" data-testid="hud-level">Niv. {lvl.level}</span>
            <span className="level-title">{lvl.title}</span>
          </div>
          <div className="xp-bar" role="progressbar" aria-valuemin={0} aria-valuemax={lvl.needed} aria-valuenow={lvl.current} aria-label="Expérience">
            <div className="xp-fill" style={{ width: `${Math.round(lvl.progress * 100)}%` }} />
          </div>
          <div className="xp-text" data-testid="hud-xp">
            {lvl.current} / {lvl.needed} XP
          </div>
        </div>
        {session.state.badges.length > 0 && (
          <div className="hud-badges" title="Badges">
            {session.state.badges.map((b) => (
              <span key={b} className="badge-icon" title={session.pack.badges[b]?.name}>{BADGE_ICONS[session.pack.badges[b]?.icon ?? ''] ?? '★'}</span>
            ))}
          </div>
        )}
      </section>

      {quest && (
        <section className="hud-quest glass" data-testid="hud-quest">
          <div className="quest-kicker">{status === 'completed' ? 'Quête terminée' : isMain ? 'Quête principale' : 'Nouvelle quête'}</div>
          <div className="quest-title">{quest.title}</div>
          {status === 'inactive' && <div className="quest-objective">Parle à {giver?.name ?? 'la directrice'} pour commencer.</div>}
          {status === 'active' && objective && (
            <>
              <div className="quest-objective" data-testid="quest-objective">
                <span className="dot" /> {objective.description}
              </div>
              <ol className="quest-steps">
                {quest.objectives.map((o) => (
                  <li key={o.id} className={session.state.quests[questId]?.completedObjectives.includes(o.id) ? 'done' : o.id === objective.id ? 'current' : ''} />
                ))}
              </ol>
            </>
          )}
          {status === 'completed' && <div className="quest-objective">Bravo ! D'autres missions arrivent bientôt.</div>}
        </section>
      )}

      <div className={`hud-area ${areaVisible ? 'visible' : ''}`}>{area}</div>

      {prompt && !dialogue && (
        <div className="hud-prompt" data-testid="hud-prompt">
          {!touch && <kbd>E</kbd>} {prompt}
        </div>
      )}

      {touch && !dialogue && <TouchControls prompt={prompt} />}

      <div className="hud-controls">
        <span><kbd>ZQSD</kbd>/<kbd>WASD</kbd>/<kbd>↑↓←→</kbd> se déplacer</span>
        <span><kbd>E</kbd> interagir</span>
        <button className="link-btn" onClick={() => store.setPaused(true)}><kbd>Échap</kbd> menu</button>
      </div>
    </div>
  );
}
