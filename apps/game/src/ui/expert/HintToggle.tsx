import { store } from '../../state/store';
import { useStore } from '../../state/useStore';

/**
 * Bouton « indice » commun aux mini-jeux. En épreuve expert, le professeur peut masquer
 * les indices (`hidden`) ou les pénaliser (`penalty` : −25 points sur la question).
 */
export function HintToggle({ show, onToggle, testId }: { show: boolean; onToggle: () => void; testId?: string }) {
  const { expert } = useStore();
  if (expert?.settings.hints === 'hidden') return null;
  const penalty = expert?.settings.hints === 'penalty' && !expert.hintUsed;
  const label = show ? "Masquer l'indice" : penalty ? 'Afficher un indice (−25 pts)' : 'Afficher un indice';
  return (
    <button
      className="link-btn"
      data-testid={testId}
      onClick={() => {
        if (!show && expert) store.expertHint();
        onToggle();
      }}
    >
      {label}
    </button>
  );
}

/** Libellé du bouton « suivant » pendant une épreuve expert. */
export function expertNextLabel(): string | null {
  const run = store.get().expert;
  if (!run) return null;
  return run.q + 1 < run.order.length ? 'Question suivante →' : "Voir le bilan de l'épreuve";
}
