import { DILUTION_LABEL, NATURE_LABEL, PH_PAPER, phColor, type Dilution, type PhNature, type PhScaleConfig } from '@elementa/core';
import type { LabState } from '../../state/store';
import { updateAnswer } from './LabPanel';

const NATURES: PhNature[] = ['acide', 'neutre', 'basique'];
const DILUTIONS: Dilution[] = ['augmente', 'diminue', 'ne-change-pas'];

/** Papier pH, échelle de teintes (choix de la valeur), nature, dilution. */
export function PhBody({ lab }: { lab: LabState<PhScaleConfig> }) {
  const { config, answer, status } = lab;
  const t = config.targets[lab.targetIndex]!;
  const locked = status === 'success';

  return (
    <>
      <section className="reaction-target">
        <div className="target-label">Solution à tester</div>
        <div className="target-name" data-testid="lab-target">{t.solution}</div>
      </section>

      <div className="lab-dip">
        <button className="btn" disabled={answer.dipped} onClick={() => updateAnswer(lab, { dipped: true })} data-testid="ph-dip">
          {answer.dipped ? 'Papier trempé' : 'Tremper le papier pH'}
        </button>
        <span
          className={`ph-paper ${answer.dipped ? 'wet' : ''}`}
          style={answer.dipped ? { background: phColor(t.ph) } : undefined}
          data-testid="ph-paper"
          aria-label={answer.dipped ? 'Papier pH coloré : compare-le à l\'échelle' : 'Papier pH sec'}
        />
      </div>

      <section aria-label="Échelle de teintes">
        <h3 className="lab-h3">Lis le pH sur l'échelle de teintes</h3>
        <div className="ph-scale">
          {PH_PAPER.map((color, ph) => (
            <button
              key={ph}
              style={{ background: color }}
              className={answer.ph === ph ? 'on' : ''}
              aria-pressed={answer.ph === ph}
              disabled={locked || !answer.dipped}
              onClick={() => updateAnswer(lab, { ph })}
              data-testid={`ph-value-${ph}`}
            >
              {ph}
            </button>
          ))}
        </div>
      </section>

      <section aria-label="Nature de la solution">
        <h3 className="lab-h3">La solution est…</h3>
        <div className="lab-chips">
          {NATURES.map((n) => (
            <button key={n} className={`chip ${answer.nature === n ? 'on' : ''}`} aria-pressed={answer.nature === n} disabled={locked} onClick={() => updateAnswer(lab, { nature: n })} data-testid={`ph-nature-${n}`}>
              {NATURE_LABEL[n]}
            </button>
          ))}
        </div>
      </section>

      {t.question === 'dilution' && (
        <section aria-label="Dilution">
          <h3 className="lab-h3">Si on ajoute beaucoup d'eau, le pH…</h3>
          <div className="lab-chips">
            {DILUTIONS.map((d) => (
              <button key={d} className={`chip ${answer.dilution === d ? 'on' : ''}`} aria-pressed={answer.dilution === d} disabled={locked} onClick={() => updateAnswer(lab, { dilution: d })} data-testid={`ph-dilution-${d}`}>
                {DILUTION_LABEL[d]}
              </button>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
