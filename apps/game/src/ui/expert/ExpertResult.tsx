import { useEffect } from 'react';
import { store } from '../../state/store';
import { useStore } from '../../state/useStore';
import { formatTime } from './ExpertHud';

/** Bilan d'une épreuve expert : score, étoiles, record personnel, rejouer. */
export function ExpertResult() {
  const { expert, session } = useStore();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        store.closeMinigame();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (!expert?.summary || !session) return null;
  const { summary, settings, record } = expert;
  const best = session.expertProgress(expert.minigameId);
  const timed = expert.results.filter((r) => r.timedOut).length;

  return (
    <div className="expert-result-backdrop">
      <section className="expert-result glass" role="dialog" aria-modal="true" aria-labelledby="expert-result-title" data-testid="expert-result">
        <div className="quest-kicker">Épreuve expert · {expert.title}</div>
        <h2 id="expert-result-title">{summary.passed ? 'Épreuve réussie !' : 'Épreuve non validée'}</h2>
        <div className="expert-stars" aria-label={`${summary.stars} étoile${summary.stars > 1 ? 's' : ''} sur 3`} data-testid="expert-stars">
          {[1, 2, 3].map((i) => <span key={i} className={i <= summary.stars ? 'on' : ''}>★</span>)}
        </div>
        <div className="expert-result-grid">
          <div><span>Score</span><strong data-testid="expert-percent">{summary.percent} %</strong><small>{summary.score} / {summary.max} pts</small></div>
          <div><span>Réussies</span><strong data-testid="expert-solved">{summary.solved} / {summary.questions}</strong>{timed > 0 && <small>{timed} hors délai</small>}</div>
          <div><span>Temps</span><strong>{formatTime(summary.seconds)}</strong><small>seuil : {settings.passPercent} %</small></div>
        </div>
        {record?.firstPass && (
          <p className="expert-note success" data-testid="expert-first-pass">
            Première réussite de cette épreuve{settings.xp > 0 ? ` : +${settings.xp} XP` : ''}.
          </p>
        )}
        {record?.newBest && !record.firstPass && (best?.runs ?? 0) > 1 && <p className="expert-note success" data-testid="expert-new-best">Nouveau record personnel !</p>}
        {!summary.passed && <p className="expert-note">Il faut au moins {settings.passPercent} % pour valider. Relis les explications du mini-jeu, puis retente : chaque essai tire de nouvelles questions.</p>}
        {best && (
          <p className="expert-best" data-testid="expert-best">
            Record : {best.bestPercent} % · {best.bestStars} ★{best.bestTimeSec != null ? ` · ${formatTime(best.bestTimeSec)}` : ''} · {best.runs} essai{best.runs > 1 ? 's' : ''}
          </p>
        )}
        <div className="expert-result-actions">
          <button className="btn" onClick={() => store.expertRetry()} data-testid="expert-retry">Rejouer l’épreuve</button>
          <button className="btn primary" autoFocus onClick={() => store.closeMinigame()} data-testid="expert-close">Retourner à l’académie</button>
        </div>
      </section>
    </div>
  );
}
