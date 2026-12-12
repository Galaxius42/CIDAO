import { matterAt, STATE_CHANGE_INFO, STATE_CHANGES, STATE_LABEL, type StateChangesConfig } from '@elementa/core';
import type { LabState } from '../../state/store';
import { updateAnswer } from './LabPanel';

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const deg = (t: number) => `${t.toLocaleString('fr-FR')} °C`;

/** Thermostat + vocabulaire des changements d'état. */
export function MatterBody({ lab }: { lab: LabState<StateChangesConfig> }) {
  const { config, answer, status } = lab;
  const t = config.targets[lab.targetIndex]!;
  const now = matterAt(answer.temperature, t.melting, t.boiling);
  const start = matterAt(t.start, t.melting, t.boiling).state;
  const locked = status === 'success';
  const setT = (delta: number) =>
    updateAnswer(lab, { temperature: Math.max(config.minTemperature, Math.min(config.maxTemperature, answer.temperature + delta)) });
  const toggle = (c: (typeof STATE_CHANGES)[number]) =>
    updateAnswer(lab, { changes: answer.changes.includes(c) ? answer.changes.filter((x) => x !== c) : [...answer.changes, c] });

  return (
    <>
      <section className="reaction-target">
        <div className="target-label">Échantillon : {t.substance} · départ {deg(t.start)} ({STATE_LABEL[start]})</div>
        <div className="target-name" data-testid="lab-target">Amène-le à l'état {STATE_LABEL[t.goal]}</div>
        <div className="lab-data">
          <span>Fusion : <b>{deg(t.melting)}</b></span>
          <span>Ébullition : <b>{deg(t.boiling)}</b></span>
        </div>
      </section>

      <section className="lab-thermostat" aria-label="Thermostat">
        <button className="btn" onClick={() => setT(-config.step * 5)} disabled={locked || answer.temperature <= config.minTemperature} data-testid="temp-down-big" aria-label={`Refroidir de ${config.step * 5} °C`}>−{config.step * 5}</button>
        <button className="btn" onClick={() => setT(-config.step)} disabled={locked || answer.temperature <= config.minTemperature} data-testid="temp-down" aria-label={`Refroidir de ${config.step} °C`}>−{config.step}</button>
        <output data-testid="matter-temp" className={`lab-temp ${now.plateau ? 'plateau' : ''}`}>{deg(answer.temperature)}</output>
        <button className="btn" onClick={() => setT(config.step)} disabled={locked || answer.temperature >= config.maxTemperature} data-testid="temp-up" aria-label={`Chauffer de ${config.step} °C`}>+{config.step}</button>
        <button className="btn" onClick={() => setT(config.step * 5)} disabled={locked || answer.temperature >= config.maxTemperature} data-testid="temp-up-big" aria-label={`Chauffer de ${config.step * 5} °C`}>+{config.step * 5}</button>
      </section>
      <p className="lab-observation" data-testid="matter-state">
        Observation : {cap(t.substance)} est à l'état <b>{STATE_LABEL[now.state]}</b>
        {now.plateau && <> — <em>{now.plateau === 'fusion' ? 'solide et liquide coexistent' : 'liquide et gaz coexistent'}</em></>}
      </p>

      <section aria-label="Changements d'état">
        <h3 className="lab-h3">Quel(s) changement(s) d'état as-tu provoqué(s) ?</h3>
        <div className="lab-chips">
          {STATE_CHANGES.map((c) => (
            <button key={c} className={`chip ${answer.changes.includes(c) ? 'on' : ''}`} aria-pressed={answer.changes.includes(c)} disabled={locked} onClick={() => toggle(c)} data-testid={`change-${c}`}>
              {STATE_CHANGE_INFO[c].label}
            </button>
          ))}
        </div>
      </section>
    </>
  );
}
