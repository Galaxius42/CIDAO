import { store } from '../state/store';
import { useStore } from '../state/useStore';
import { challengeInfo, live } from '../state/live';

/** Mode classe : statut de connexion, défi en cours et barre de réactions. */
export function LiveHud() {
  const { live: l, pack, dialogue, paused } = useStore();
  if (!l) return null;
  const emotes = pack?.emotes ?? [];
  const ch = l.challenge;
  const done = !!ch && l.challengeDone === ch.id;
  const info = ch ? challengeInfo(ch) : null;
  const statusText =
    l.status === 'online'
      ? `${l.online} en ligne`
      : l.status === 'connecting'
        ? 'connexion…'
        : l.status === 'reconnecting'
          ? 'reconnexion…'
          : 'déconnecté·e';

  return (
    <>
      <div className="live-panel">
        <div className={`live-chip glass ${l.status}`} data-testid="live-status" data-status={l.status}>
          <span className="live-dot" aria-hidden />
          <span className="live-title">{l.title || 'Classe'}</span>
          <span className="live-count">{statusText}</span>
          {l.me && <span className="live-me">· {l.me.pseudo}</span>}
          {l.status === 'ended' && (
            <button className="icon-btn small" onClick={() => live.leave()} aria-label="Masquer" title="Masquer">×</button>
          )}
        </div>
        {ch && l.status !== 'ended' && (
          <div className={`live-challenge glass ${done ? 'done' : ''}`} data-testid="live-challenge">
            <div className="quest-kicker">Défi de la classe</div>
            <div className="live-challenge-title">{info?.title ?? 'Défi'}</div>
            {info && <div className="note">{info.minigame}</div>}
            {done ? (
              <div className="live-challenge-done">Défi réussi ✔</div>
            ) : (
              <button
                className="btn primary small"
                disabled={!!dialogue || paused}
                onClick={() => store.openMinigame(ch.minigameId, { id: ch.id, target: ch.target })}
                data-testid="challenge-start"
              >
                Relever le défi
              </button>
            )}
          </div>
        )}
      </div>
      {l.status === 'online' && emotes.length > 0 && (
        <div className="emote-bar glass" role="toolbar" aria-label="Réactions">
          {emotes.map((e, i) => (
            <button
              key={e.id}
              className="emote-btn"
              title={`${e.label} (touche ${i + 1})`}
              aria-label={e.label}
              onClick={() => live.sendEmote(e.id)}
              data-testid={`emote-${e.id}`}
            >
              <span aria-hidden>{e.icon}</span>
              <kbd>{i + 1}</kbd>
            </button>
          ))}
        </div>
      )}
    </>
  );
}
