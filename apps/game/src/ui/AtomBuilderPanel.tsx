import { useEffect, useState } from 'react';
import { analyzeAtom, checkAtom, electronConfigLabel, elementBySymbol, type AtomState } from '@elementa/core';
import { store, challengeDoneLabel } from '../state/store';
import { useStore } from '../state/useStore';
import { reportChallengeAttempt } from '../state/live';
import { HintToggle, expertNextLabel } from './expert/HintToggle';

type Kind = keyof AtomState;

const PARTICLES: { kind: Kind; label: string; charge: string; icon: string; key: string }[] = [
  { kind: 'protons', label: 'Protons', charge: 'charge +1 · dans le noyau', icon: 'proton', key: 'P' },
  { kind: 'neutrons', label: 'Neutrons', charge: 'charge 0 · dans le noyau', icon: 'neutron', key: 'N' },
  { kind: 'electrons', label: 'Électrons', charge: 'charge −1 · autour du noyau', icon: 'electron', key: 'E' },
];

export function AtomBuilderPanel() {
  const { minigame, session, expert } = useStore();
  const [showHint, setShowHint] = useState(false);

  useEffect(() => setShowHint(false), [minigame?.targetIndex]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mg = store.get().minigame;
      if (!mg || mg.status === 'complete' || (e.target as HTMLElement)?.tagName === 'INPUT') return;
      const p = PARTICLES.find((x) => x.key === e.key.toUpperCase());
      if (p && mg.status !== 'success') {
        change(p.kind, e.shiftKey ? -1 : 1);
        e.preventDefault();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (mg.status === 'success' || store.get().expert?.questionOver) next();
        else validate();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        store.closeMinigame();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (!minigame || !session) return null;
  const { config, atom, targetIndex, status, feedback } = minigame;
  const target = config.targets[targetIndex]!;
  const targetEl = elementBySymbol(target.symbol)!;
  const analysis = analyzeAtom(atom);
  const progress = session.minigameProgress(config.id);

  return (
    <aside className="atom-panel glass" data-testid="atom-panel" aria-label="Banc atomique">
      <header className="atom-header">
        <div>
          <div className="quest-kicker">Banc atomique</div>
          <h2>{config.title.replace(/^Banc atomique — /, '')}</h2>
        </div>
        <button className="icon-btn" onClick={() => store.closeMinigame()} aria-label="Quitter le banc atomique" title="Quitter (Échap)">×</button>
      </header>

      {!expert && <ol className="atom-steps">
        {config.targets.map((t, i) => (
          <li key={t.symbol} className={progress.completedTargets.includes(t.symbol) ? 'done' : i === targetIndex ? 'current' : ''}>
            {t.symbol}
          </li>
        ))}
      </ol>}

      {status === 'complete' ? (
        <div className="atom-complete" data-testid="atom-complete">
          <div className="big-check">✦</div>
          <h3>Protocole terminé !</h3>
          <p>Tu as reconstruit les {config.targets.length} atomes. Tu sais désormais que le nombre de protons (Z) détermine l'élément, que les neutrons complètent le noyau, et que les électrons se rangent en couches.</p>
          <button className="btn primary" autoFocus onClick={() => store.closeMinigame()} data-testid="atom-close">Retourner à l'académie</button>
        </div>
      ) : (
        <>
          <section className="atom-target" style={{ ['--el' as string]: targetEl.color }}>
            <div className="el-tile">
              <span className="el-z">{targetEl.z}</span>
              <span className="el-symbol">{targetEl.symbol}</span>
              <span className="el-name">{targetEl.name}</span>
            </div>
            <div>
              <div className="target-label">Construis un atome de</div>
              <div className="target-name" data-testid="atom-target">{targetEl.name}</div>
              <HintToggle show={showHint} onToggle={() => setShowHint((v) => !v)} testId="atom-hint-toggle" />
            </div>
          </section>
          {showHint && <p className="atom-hint">{target.hint}</p>}

          <section className="particles">
            {PARTICLES.map((p) => (
              <div className="particle-row" key={p.kind}>
                <img src={`assets/fx/${p.icon}.png`} alt="" className="particle-icon" />
                <div className="particle-label">
                  <strong>{p.label}</strong>
                  <small>{p.charge}</small>
                </div>
                <div className="stepper">
                  <button onClick={() => change(p.kind, -1)} disabled={atom[p.kind] === 0 || status === 'success'} aria-label={`Retirer un ${p.label.toLowerCase().slice(0, -1)}`} data-testid={`remove-${p.kind}`}>−</button>
                  <output data-testid={`count-${p.kind}`}>{atom[p.kind]}</output>
                  <button
                    onClick={() => change(p.kind, 1)}
                    disabled={atom[p.kind] >= config.maxParticles[p.kind] || status === 'success'}
                    aria-label={`Ajouter un ${p.label.toLowerCase().slice(0, -1)}`}
                    data-testid={`add-${p.kind}`}
                  >
                    +
                  </button>
                </div>
              </div>
            ))}
          </section>

          <section className="atom-analysis" data-testid="atom-analysis">
            <div><span>Élément</span><strong>{atom.protons === 0 ? '—' : analysis.element?.name ?? 'Inconnu'}</strong></div>
            <div><span>Z (protons)</span><strong>{atom.protons}</strong></div>
            <div><span>A (masse)</span><strong>{analysis.massNumber}</strong></div>
            <div><span>Charge</span><strong>{analysis.charge === 0 ? 'neutre' : `${analysis.charge > 0 ? '+' : ''}${analysis.charge}`}</strong></div>
            {config.showShells && <div className="wide"><span>Couches</span><strong>{electronConfigLabel(atom.electrons)}</strong></div>}
          </section>

          {feedback.length > 0 && (
            <div className={`atom-feedback ${status}`} role="alert" data-testid="atom-feedback">
              {status === 'success' && <strong>Atome conforme !{expert ? '' : ` +${target.xp} XP`}</strong>}
              {status === 'error' && <strong>{expert?.questionOver ? 'Question perdue' : 'Pas encore…'}</strong>}
              <ul>{feedback.map((f) => <li key={f}>{f}</li>)}</ul>
            </div>
          )}

          <footer className="atom-actions">
            {status === 'success' || expert?.questionOver ? (
              <button className="btn primary" autoFocus onClick={next} data-testid="atom-next">
                {expertNextLabel() ?? (minigame.challenge ? challengeDoneLabel(minigame.challenge) : targetIndex + 1 < config.targets.length ? 'Atome suivant →' : 'Terminer le protocole')}
              </button>
            ) : (
              <button className="btn primary" onClick={validate} disabled={atom.protons + atom.neutrons + atom.electrons === 0} data-testid="atom-validate">
                Valider l'atome <kbd>Entrée</kbd>
              </button>
            )}
            <p className="note">Raccourcis : <kbd>P</kbd> <kbd>N</kbd> <kbd>E</kbd> ajoutent, <kbd>Maj</kbd> + touche retire.</p>
          </footer>
        </>
      )}
    </aside>
  );
}

function change(kind: Kind, delta: number) {
  const mg = store.get().minigame;
  if (!mg || mg.status === 'success') return;
  const value = Math.max(0, Math.min(mg.config.maxParticles[kind], mg.atom[kind] + delta));
  store.setAtom({ ...mg.atom, [kind]: value });
}

function validate() {
  const { minigame: mg, session } = store.get();
  if (!mg || !session || mg.status === 'success') return;
  const target = mg.config.targets[mg.targetIndex]!;
  const z = elementBySymbol(target.symbol)!.z;
  session.recordAttempt(mg.config.id);
  const result = checkAtom(mg.atom, target, z);
  if (store.get().expert) return store.expertAnswer(result.success, result.success ? (target.fact ? [target.fact] : []) : result.feedback);
  if (result.success) {
    session.completeTarget(mg.config.id, target.symbol, target.xp);
    store.minigameResult(true, target.fact ? [target.fact] : []);
  } else {
    store.minigameResult(false, result.feedback);
  }
  reportChallengeAttempt(result.success);
}

function next() {
  const { minigame: mg, session } = store.get();
  if (!mg || !session) return;
  if (store.get().expert) return store.expertNext();
  // Défi de la classe : une seule cible, on revient dans l'académie.
  if (mg.challenge) return store.closeMinigame();
  if (mg.targetIndex + 1 >= mg.config.targets.length) session.completeMinigame(mg.config.id, mg.config.completionXp);
  store.nextTarget();
}
