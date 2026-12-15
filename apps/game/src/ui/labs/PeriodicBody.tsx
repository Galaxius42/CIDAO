import { cellExists, elementAtCell, elementBySymbol, PERIODIC_COLUMNS, PERIODIC_ROWS, periodicShells, type PeriodicTableConfig } from '@elementa/core';
import type { LabState } from '../../state/store';
import { useStore } from '../../state/useStore';
import { updateAnswer } from './LabPanel';

const SHELLS = ['K', 'L', 'M', 'N'];

/** Fiche de l'élément + grille du tableau périodique (Z ≤ 20). */
export function PeriodicBody({ lab }: { lab: LabState<PeriodicTableConfig> }) {
  const { session } = useStore();
  const { config, answer, status } = lab;
  const t = config.targets[lab.targetIndex]!;
  const el = elementBySymbol(t.symbol)!;
  const done = new Set([...config.landmarks, ...(session?.minigameProgress(config.id).completedTargets ?? [])]);
  if (status === 'success') done.add(t.symbol);
  const locked = status === 'success';

  return (
    <>
      <section className="atom-target" style={{ ['--el' as string]: el.color }}>
        <div className="el-tile">
          <span className="el-z">{el.z}</span>
          <span className="el-symbol">{el.symbol}</span>
          <span className="el-name">{el.name}</span>
        </div>
        <div>
          <div className="target-label">Range cet élément</div>
          <div className="target-name" data-testid="lab-target">{el.name}</div>
          <div className="lab-data">
            <span>Z = <b>{el.z}</b></span>
            {config.showConfiguration && (
              <span data-testid="periodic-config">
                {periodicShells(el.z).map((n, i) => `(${SHELLS[i]})${n}`).join(' ')}
              </span>
            )}
          </div>
        </div>
      </section>

      <table className="periodic" aria-label="Tableau périodique (20 premiers éléments)">
        <thead>
          <tr>
            <th aria-label="Ligne" />
            {PERIODIC_COLUMNS.map((c) => <th key={c} scope="col">{c}</th>)}
          </tr>
        </thead>
        <tbody>
          {PERIODIC_ROWS.map((row) => (
            <tr key={row}>
              <th scope="row">{row}</th>
              {PERIODIC_COLUMNS.map((column) => {
                if (!cellExists(row, column)) return <td key={column} className="gap" />;
                const occupant = elementAtCell(row, column);
                const shown = occupant && done.has(occupant.symbol) ? occupant : undefined;
                const selected = answer?.row === row && answer.column === column;
                return (
                  <td key={column}>
                    <button
                      className={`cell ${shown ? 'filled' : ''} ${selected ? 'selected' : ''}`}
                      style={shown ? { ['--el' as string]: shown.color } : undefined}
                      disabled={locked || !!shown}
                      aria-pressed={selected}
                      aria-label={shown ? `${shown.name}, ligne ${row}, colonne ${column}` : `Case vide, ligne ${row}, colonne ${column}`}
                      onClick={() => updateAnswer(lab, { row, column })}
                      data-testid={`cell-${row}-${column}`}
                    >
                      {shown?.symbol ?? (selected ? el.symbol : '')}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="lab-observation">Ligne = période · colonne = famille. Clique sur la case où ranger {el.name.toLowerCase()}.</p>
    </>
  );
}
