import { useEffect, useRef } from 'react';
import { useStore } from '../state/useStore';
import { sfx, type Sfx } from '../state/audio';

const SOUND: Partial<Record<string, Sfx>> = { item: 'xp', codex: 'quest', xp: 'xp', level: 'badge', badge: 'badge', quest: 'quest', objective: 'xp' };

const ICON: Record<string, string> = { quest: '📜', objective: '✔', xp: '✦', level: '★', badge: '⚛', info: 'ℹ', save: '💾', item: '🎒', codex: '📖' };

export function Toasts() {
  const { toasts } = useStore();
  const lastId = useRef(0);
  useEffect(() => {
    const fresh = toasts.filter((t) => t.id > lastId.current);
    if (!fresh.length) return;
    lastId.current = Math.max(...fresh.map((t) => t.id));
    const sound = fresh.map((t) => SOUND[t.kind]).find(Boolean);
    if (sound) sfx(sound);
  }, [toasts]);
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
