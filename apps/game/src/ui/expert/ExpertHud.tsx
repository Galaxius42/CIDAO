import { useEffect, useState } from 'react';
import { attemptsLeft, expertClock } from '@elementa/core';
import { store } from '../../state/store';
import { useStore } from '../../state/useStore';

/** Bandeau de l'épreuve expert : question, chronomètre et essais restants. */
export function ExpertHud() {
  const { expert } = useStore();
  const [now, setNow] = useState(() => performance.now());

  useEffect(() => {
    const id = window.setInterval(() => {
      setNow(performance.now());
      store.expertTick();
    }, 250);
    return () => window.clearInterval(id);
  }, []);

  if (!expert || expert.summary) return null;
  const { settings, q, order, attempts } = expert;
  // Le chronomètre de la question s'arrête quand elle est terminée.
  const end = expert.questionOver ? (expert.results.at(-1)?.seconds ?? 0) * 1000 + expert.questionStartedAt : now;
  const clock = expertClock(settings.timer, (end - expert.startedAt) / 1000, (end - expert.questionStartedAt) / 1000);
  const left = attemptsLeft(settings, attempts);
  const urgent = !!clock && !clock.overtime && clock.remaining <= Math.min(10, clock.limit / 4);

  return (
    <div className="expert-hud glass" data-testid="expert-hud" role="status" aria-label="Épreuve expert">
      <div className="expert-hud-title">
        <span className="quest-kicker">Épreuve expert</span>
        <strong>{expert.title}</strong>
      </div>
      <div className="expert-hud-stat">
        <span>Question</span>
        <strong data-testid="expert-question">{q + 1} / {order.length}</strong>
      </div>
      {clock && (
        <div className={`expert-hud-stat timer ${urgent ? 'urgent' : ''} ${clock.overtime ? 'overtime' : ''}`}>
          <span>{settings.timer.mode === 'total' ? 'Temps de l’épreuve' : 'Temps de la question'}</span>
          <strong data-testid="expert-timer">{clock.overtime ? `+${formatTime(clock.elapsed - clock.limit)}` : formatTime(clock.remaining)}</strong>
          <i className="expert-bar" style={{ ['--p' as string]: String(Math.min(1, clock.elapsed / clock.limit)) }} />
        </div>
      )}
      <div className="expert-hud-stat">
        <span>Essais</span>
        <strong data-testid="expert-attempts">{left === Infinity ? '∞' : Math.max(0, left)}</strong>
      </div>
    </div>
  );
}

export function formatTime(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
