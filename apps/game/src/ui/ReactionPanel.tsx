import { Fragment, useEffect, useState } from 'react';
import { analyzeEquation, checkEquation, formatFormula, type EquationSpecies } from '@elementa/core';
import { store, challengeDoneLabel } from '../state/store';
import { HintToggle, expertNextLabel } from './expert/HintToggle';
import { useStore } from '../state/useStore';
import { reportChallengeAttempt } from '../state/live';

/** Panneau de commande de la balance des réactions (la balance elle-même est dessinée par ReactionLab). */
export function ReactionPanel() {
  const { reaction, session, expert } = useStore();
  const [showHint, setShowHint] = useState(false);

  useEffect(() => setShowHint(false), [reaction?.targetIndex]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const r = store.get().reaction;
      if (!r || r.status === 'complete') return;
      if (e.key === 'Enter') {
        e.preventDefault();
        if (r.status === 'success' || store.get().expert?.questionOver) next();
        else validate();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        store.closeMinigame();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (!reaction || !session) return null;
  const { config, coefficients, targetIndex, status, feedback } = reaction;
  const target = config.targets[targetIndex]!;
  const analysis = analyzeEquation(target, coefficients);
  const progress = session.minigameProgress(config.id);
  const nr = target.reactants.length;
  const locked = status === 'success' || !!expert?.questionOver;

  const side = (list: EquationSpecies[], offset: number) =>
    list.map((sp, i) => {
      const index = offset + i;
      const c = coefficients[index]!;
      return (
        <div className="species-row" key={`${sp.formula}-${index}`}>
          <div className="species-label">
            <strong className="formula">{formatFormula(sp.formula)}</strong>
            <small>{sp.name}</small>
          </div>
          <div className="stepper">
            <button onClick={() => change(index, -1)} disabled={c <= 1 || locked} aria-label={`Diminuer le coefficient de ${sp.name}`} data-testid={`remove-coef-${index}`}>−</button>
            <output data-testid={`coef-${index}`}>{c}</output>
            <button onClick={() => change(index, 1)} disabled={c >= config.maxCoefficient || locked} aria-label={`Augmenter le coefficient de ${sp.name}`} data-testid={`add-coef-${index}`}>+</button>
          </div>
        </div>
      );
    });

  const term = (sp: EquationSpecies, c: number) => (
    <span className="eq-term">
      <span className={`eq-coef ${c === 1 ? 'one' : ''}`}>{c}</span>
      {formatFormula(sp.formula)}
    </span>
  );

  return (
    <aside className="atom-panel reaction-panel glass" data-testid="reaction-panel" aria-label="Balance des réactions">
      <header className="atom-header">
        <div>
          <div className="quest-kicker">Conservation des atomes</div>
          <h2>{config.title}</h2>
        </div>
        <button className="icon-btn" onClick={() => store.closeMinigame()} aria-label="Quitter la balance des réactions" title="Quitter (Échap)">×</button>
      </header>

      {!expert && <ol className="atom-steps">
        {config.targets.map((t, i) => (
          <li key={t.id} title={t.label} className={progress.completedTargets.includes(t.id) ? 'done' : i === targetIndex ? 'current' : ''}>
            {i + 1}
          </li>
        ))}
      </ol>}

      {status === 'complete' ? (
        <div className="atom-complete" data-testid="reaction-complete">
          <div className="big-check">⚖</div>
          <h3>Toutes les équations sont équilibrées !</h3>
          <p>Au cours d'une transformation chimique, les atomes se réarrangent mais se conservent : il y en a autant de chaque sorte avant et après. C'est pourquoi la masse totale ne change pas.</p>
          <button className="btn primary" autoFocus onClick={() => store.closeMinigame()} data-testid="reaction-close">Retourner à l'académie</button>
        </div>
      ) : (
        <>
          <section className="reaction-target">
            <div className="target-label">Équilibre l'équation</div>
            <div className="target-name" data-testid="reaction-target">{target.label}</div>
            <div className="equation" data-testid="reaction-equation" aria-label="Équation de réaction">
              {target.reactants.map((sp, i) => (
                <Fragment key={`r${i}`}>{i > 0 && <span className="eq-op">+</span>}{term(sp, coefficients[i]!)}</Fragment>
              ))}
              <span className="eq-op eq-arrow">→</span>
              {target.products.map((sp, i) => (
                <Fragment key={`p${i}`}>{i > 0 && <span className="eq-op">+</span>}{term(sp, coefficients[nr + i]!)}</Fragment>
              ))}
            </div>
            <HintToggle show={showHint} onToggle={() => setShowHint((v) => !v)} testId="reaction-hint-toggle" />
          </section>
          {showHint && <p className="atom-hint">{target.hint}</p>}

          <section className="species">
            <h3>Réactifs</h3>
            {side(target.reactants, 0)}
            <h3>Produits</h3>
            {side(target.products, nr)}
          </section>

          <table className="atom-count" data-testid="reaction-counts">
            <thead>
              <tr><th>Atomes</th><th>Réactifs</th><th>Produits</th><th aria-label="État" /></tr>
            </thead>
            <tbody>
              {analysis.elements.map((s) => {
                const l = analysis.left[s] ?? 0;
                const r = analysis.right[s] ?? 0;
                return (
                  <tr key={s} className={l === r ? 'equal' : 'diff'} data-testid={`count-${s}`}>
                    <th>{s}</th><td>{l}</td><td>{r}</td><td>{l === r ? '✓' : '≠'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {(feedback.length > 0 || status === 'success') && (
            <div className={`atom-feedback ${status}`} role="alert" data-testid="reaction-feedback">
              {status === 'success' && <strong>Équation équilibrée !{expert ? '' : ` +${target.xp} XP`}</strong>}
              {status === 'error' && <strong>{expert?.questionOver ? 'Question perdue' : 'Pas encore…'}</strong>}
              <ul>{feedback.map((f) => <li key={f}>{f}</li>)}</ul>
            </div>
          )}

          <footer className="atom-actions">
            {status === 'success' || expert?.questionOver ? (
              <button className="btn primary" autoFocus onClick={next} data-testid="reaction-next">
                {expertNextLabel() ?? (reaction.challenge ? challengeDoneLabel(reaction.challenge) : targetIndex + 1 < config.targets.length ? 'Équation suivante →' : 'Terminer')}
              </button>
            ) : (
              <button className="btn primary" onClick={validate} data-testid="reaction-validate">
                Valider l'équation <kbd>Entrée</kbd>
              </button>
            )}
          </footer>
        </>
      )}
    </aside>
  );
}

function change(index: number, delta: number) {
  const r = store.get().reaction;
  if (!r || r.status === 'success') return;
  const coefficients = [...r.coefficients];
  coefficients[index] = Math.max(1, Math.min(r.config.maxCoefficient, coefficients[index]! + delta));
  store.setCoefficients(coefficients);
}

function validate() {
  const { reaction: r, session } = store.get();
  if (!r || !session || r.status === 'success') return;
  const target = r.config.targets[r.targetIndex]!;
  session.recordAttempt(r.config.id);
  const result = checkEquation(target, r.coefficients);
  if (store.get().expert) return store.expertAnswer(result.ok, result.feedback);
  if (result.ok) {
    session.completeTarget(r.config.id, target.id, target.xp, `Équation équilibrée : ${target.label}`);
    store.reactionResult(true, result.feedback);
  } else {
    store.reactionResult(false, result.feedback);
  }
  reportChallengeAttempt(result.ok);
}

function next() {
  const { reaction: r, session } = store.get();
  if (!r || !session) return;
  if (store.get().expert) return store.expertNext();
  // Défi de la classe : une seule cible, on revient dans l'académie.
  if (r.challenge) return store.closeMinigame();
  if (r.targetIndex + 1 >= r.config.targets.length) session.completeMinigame(r.config.id, r.config.completionXp);
  store.nextReaction();
}
