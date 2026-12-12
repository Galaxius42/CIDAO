import { ionById, observationLabel, reagentById, type IonTestsConfig } from '@elementa/core';
import type { LabState } from '../../state/store';
import { updateAnswer } from './LabPanel';

/** Réactifs, observations et conclusion. */
export function IonBody({ lab }: { lab: LabState<IonTestsConfig> }) {
  const { config, answer, status } = lab;
  const t = config.targets[lab.targetIndex]!;
  const ion = ionById(t.ion)!;
  const locked = status === 'success';

  return (
    <>
      <section className="reaction-target">
        <div className="target-label">Identifie l'ion présent dans</div>
        <div className="target-name" data-testid="lab-target">{t.label}</div>
        <div className="lab-data"><span>Aspect : solution <b>{ion.appearance}</b></span></div>
      </section>

      <section aria-label="Réactifs">
        <h3 className="lab-h3">Verser quelques gouttes sur un échantillon</h3>
        <div className="lab-reagents">
          {config.reagents.map((id) => {
            const r = reagentById(id)!;
            const used = answer.tests.includes(id);
            return (
              <button key={id} className="btn" disabled={locked || used} onClick={() => updateAnswer(lab, { tests: [...answer.tests, id] })} data-testid={`reagent-${id}`}>
                {r.name} <small>{r.formula}</small>
              </button>
            );
          })}
        </div>
      </section>

      <ul className="lab-observations" data-testid="ion-observations" aria-live="polite">
        {answer.tests.length === 0 && <li className="muted">Aucun test pour l'instant.</li>}
        {answer.tests.map((id, i) => (
          <li key={id}>
            <b>Tube {i + 1}</b> · {reagentById(id)!.name} : {observationLabel(t.ion, id)}
          </li>
        ))}
      </ul>

      <section aria-label="Conclusion">
        <h3 className="lab-h3">Conclusion : le flacon contient…</h3>
        <div className="lab-chips">
          {t.choices.map((c) => {
            const info = ionById(c)!;
            return (
              <button key={c} className={`chip ${answer.ion === c ? 'on' : ''}`} aria-pressed={answer.ion === c} disabled={locked} onClick={() => updateAnswer(lab, { ion: c })} data-testid={`ion-choice-${c}`}>
                <b>{info.formula}</b> {info.name}
              </button>
            );
          })}
        </div>
      </section>
    </>
  );
}
