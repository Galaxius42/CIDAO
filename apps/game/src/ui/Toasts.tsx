import { useStore } from '../state/useStore';

const ICON: Record<string, string> = { quest: '📜', objective: '✔', xp: '✦', level: '★', badge: '⚛', info: 'ℹ', save: '💾' };

export function Toasts() {
  const { toasts } = useStore();
  return (
    <div className="toasts" aria-live="polite" data-testid="toasts">
      {toasts.map((t) => (
        <div key={t.id} className={`toast toast-${t.kind}`}>
          <span className="toast-icon">{ICON[t.kind]}</span>
          <div>
            <div className="toast-title">{t.title}</div>
            {t.body && <div className="toast-body">{t.body}</div>}
          </div>
        </div>
      ))}
    </div>
  );
}
