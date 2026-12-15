import { useEffect, useState } from 'react';
import { store } from '../state/store';
import { useStore } from '../state/useStore';
import { SettingsPanel } from './MainMenu';

export function PauseMenu() {
  const { session } = useStore();
  const [panel, setPanel] = useState<'main' | 'journal' | 'settings'>('main');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && panel !== 'main') {
        e.preventDefault();
        setPanel('main');
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [panel]);

  if (!session) return null;
  return (
    <div className="modal-layer" data-testid="pause-menu">
      <div className="menu-card glass pause">
        {panel === 'main' && (
          <nav className="menu-buttons">
            <h2>Pause</h2>
            <button className="btn primary" autoFocus onClick={() => store.setPaused(false)}>Reprendre</button>
            <button className="btn" onClick={() => setPanel('journal')}>Journal de quêtes</button>
            <button className="btn" onClick={() => store.save(false)} data-testid="pause-save">Sauvegarder</button>
            <button className="btn ghost" onClick={() => setPanel('settings')}>Paramètres</button>
            <button className="btn ghost" onClick={() => store.quitToMenu()}>Quitter vers le menu</button>
          </nav>
        )}
        {panel === 'journal' && (
          <div className="menu-form journal">
            <h2>Journal de quêtes</h2>
            {Object.values(session.pack.quests).map((q) => {
              const status = session.questStatus(q.id);
              const done = session.state.quests[q.id]?.completedObjectives ?? [];
              return (
                <article key={q.id} className="journal-quest">
                  <h3>
                    {q.title} <span className={`status status-${status}`}>{{ inactive: 'Non commencée', active: 'En cours', completed: 'Terminée' }[status]}</span>
                  </h3>
                  <p>{q.summary}</p>
                  {status !== 'inactive' && (
                    <ul>
                      {q.objectives.map((o) => (
                        <li key={o.id} className={done.includes(o.id) ? 'done' : ''}>
                          {done.includes(o.id) ? '✔' : '○'} {o.description}
                        </li>
                      ))}
                    </ul>
                  )}
                  <p className="note">Récompense : {q.rewards.xp} XP{q.rewards.badge ? ` + badge « ${session.pack.badges[q.rewards.badge]?.name} »` : ''}</p>
                </article>
              );
            })}
            <button className="btn ghost" onClick={() => setPanel('main')}>Retour</button>
          </div>
        )}
        {panel === 'settings' && <SettingsPanel inGame onBack={() => setPanel('main')} />}
      </div>
    </div>
  );
}
