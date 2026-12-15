import { useEffect, useState, type ReactNode } from 'react';
import { checkLabAnswer, minigameTargets, MINIGAME_KIND_LABEL, type LabConfig } from '@elementa/core';
import { store, type LabState, challengeDoneLabel } from '../../state/store';
import { useStore } from '../../state/useStore';
import { HintToggle, expertNextLabel } from '../expert/HintToggle';
import { reportChallengeAttempt } from '../../state/live';
import { MatterBody } from './MatterBody';
import { PeriodicBody } from './PeriodicBody';
import { IonBody } from './IonBody';
import { PhBody } from './PhBody';

/** Libellés de l'interface propres à chaque atelier (pas de contenu pédagogique : il vient du pack). */
const UI: Record<LabConfig['type'], { validate: string; next: string; success: string; icon: string }> = {
  'state-changes': { validate: 'Valider', next: 'Échantillon suivant →', success: 'Changement d\'état réussi !', icon: '🌡' },
  'periodic-table': { validate: 'Placer l\'élément', next: 'Élément suivant →', success: 'Bien rangé !', icon: '▦' },
  'ion-tests': { validate: 'Conclure', next: 'Flacon suivant →', success: 'Ion identifié !', icon: '⚗' },
  'ph-scale': { validate: 'Valider la mesure', next: 'Solution suivante →', success: 'Mesure juste !', icon: '◐' },
};

/**
 * Panneau commun des ateliers : en-tête, progression, retours, validation.
 * Le corps (commandes propres à l'atelier) dépend du type ; la scène Phaser correspondante dessine l'expérience.
 */
export function LabPanel() {
  const { lab, session, expert } = useStore();
  const [showHint, setShowHint] = useState(false);

  useEffect(() => setShowHint(false), [lab?.targetIndex, lab?.config.id]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const l = store.get().lab;
      if (!l || l.status === 'complete') return;
      if (e.key === 'Escape') {
        e.preventDefault();
        store.closeMinigame();
      } else if (e.key === 'Enter' && (e.target as HTMLElement)?.tagName !== 'BUTTON') {
        e.preventDefault();
        if (l.status === 'success' || store.get().expert?.questionOver) next();
        else validate();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (!lab || !session) return null;
  const { config, targetIndex, status, feedback } = lab;
  const ui = UI[config.type];
  const targets = minigameTargets(config);
  const progress = session.minigameProgress(config.id);
  const target = config.targets[targetIndex]!;

  let body: ReactNode;
  switch (lab.config.type) {
    case 'state-changes':
      body = <MatterBody lab={lab as LabState<typeof lab.config>} />;
      break;
    case 'periodic-table':
      body = <PeriodicBody lab={lab as LabState<typeof lab.config>} />;
      break;
    case 'ion-tests':
      body = <IonBody lab={lab as LabState<typeof lab.config>} />;
      break;
    case 'ph-scale':
      body = <PhBody lab={lab as LabState<typeof lab.config>} />;
      break;
  }

  return (
    <aside className={`atom-panel lab-panel lab-${config.type} glass`} data-testid="lab-panel" data-lab={config.type} aria-label={config.title}>
      <header className="atom-header">
        <div>
          <div className="quest-kicker">{MINIGAME_KIND_LABEL[config.type]}</div>
          <h2>{config.title}</h2>
        </div>
        <button className="icon-btn" onClick={() => store.closeMinigame()} aria-label={`Quitter : ${config.title}`} title="Quitter (Échap)">×</button>
      </header>

      {!expert && <ol className="atom-steps">
        {targets.map((t, i) => (
          <li key={t.key} title={config.type === 'ion-tests' ? undefined : t.label} className={progress.completedTargets.includes(t.key) ? 'done' : i === targetIndex ? 'current' : ''}>
            {config.type === 'periodic-table' ? t.key : i + 1}
          </li>
        ))}
      </ol>}

      {status === 'complete' ? (
        <div className="atom-complete" data-testid="lab-complete">
          <div className="big-check">{ui.icon}</div>
          <h3>Atelier terminé !</h3>
          <p>{config.intro}</p>
          <button className="btn primary" autoFocus onClick={() => store.closeMinigame()} data-testid="lab-close">Retourner à l'académie</button>
        </div>
      ) : (
        <>
          {targetIndex === 0 && status === 'building' && progress.completedTargets.length === 0 && (!lab.challenge || lab.challenge.purpose) && <p className="lab-intro">{config.intro}</p>}
          {body}
          <HintToggle show={showHint} onToggle={() => setShowHint((v) => !v)} testId="lab-hint-toggle" />
          {showHint && <p className="atom-hint" data-testid="lab-hint">{target.hint}</p>}

          {(feedback.length > 0 || status === 'success') && (
            <div className={`atom-feedback ${status}`} role="alert" data-testid="lab-feedback">
              {status === 'success' && <strong>{ui.success}{expert ? '' : ` +${target.xp} XP`}</strong>}
              {status === 'error' && <strong>{expert?.questionOver ? 'Question perdue' : 'Pas encore…'}</strong>}
              <ul>{feedback.map((f) => <li key={f}>{f}</li>)}</ul>
            </div>
          )}

          <footer className="atom-actions">
            {status === 'success' || expert?.questionOver ? (
              <button className="btn primary" autoFocus onClick={next} data-testid="lab-next">
                {expertNextLabel() ?? (lab.challenge ? challengeDoneLabel(lab.challenge) : targetIndex + 1 < config.targets.length ? ui.next : 'Terminer')}
              </button>
            ) : (
              <button className="btn primary" onClick={validate} data-testid="lab-validate">
                {ui.validate} <kbd>Entrée</kbd>
              </button>
            )}
          </footer>
        </>
      )}
    </aside>
  );
}

function validate() {
  const { lab, session } = store.get();
  if (!lab || !session || lab.status === 'success' || lab.status === 'complete') return;
  session.recordAttempt(lab.config.id);
  const result = checkLabAnswer(lab.config, lab.targetIndex, lab.answer);
  if (store.get().expert) return store.expertAnswer(result.ok, result.feedback);
  if (result.ok) {
    const ref = minigameTargets(lab.config)[lab.targetIndex]!;
    session.completeTarget(lab.config.id, ref.key, lab.config.targets[lab.targetIndex]!.xp, `${lab.config.title} : ${ref.label}`);
  }
  store.labResult(result.ok, result.feedback);
  reportChallengeAttempt(result.ok);
}

function next() {
  const { lab, session } = store.get();
  if (!lab || !session) return;
  if (store.get().expert) return store.expertNext();
  // Défi de la classe : une seule cible, on revient dans l'académie.
  if (lab.challenge) return store.closeMinigame();
  if (lab.targetIndex + 1 >= lab.config.targets.length) session.completeMinigame(lab.config.id, lab.config.completionXp);
  store.nextLab();
}

/** Raccourci typé pour modifier la réponse de l'atelier ouvert (ignoré après une réussite). */
export function updateAnswer<C extends LabConfig>(lab: LabState<C>, patch: Partial<LabState<C>['answer']> | LabState<C>['answer']) {
  if (lab.status === 'success' || store.get().expert?.questionOver) return;
  const current = lab.answer;
  const answer = current && typeof current === 'object' && patch && typeof patch === 'object' ? { ...current, ...patch } : patch;
  store.setLabAnswer<C>(answer as LabState<C>['answer']);
}
