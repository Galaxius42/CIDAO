import { useCallback, useEffect, useRef, useState } from 'react';
import { store } from '../state/store';
import { useStore } from '../state/useStore';
import { Portrait } from './Portrait';
import { uiSound } from '../state/audio';

const SPEED = { slow: 22, normal: 45, fast: 110 } as const; // caractères / seconde

export function DialogBox() {
  const { dialogue, session, settings } = useStore();
  const [shown, setShown] = useState(0);
  const [selected, setSelected] = useState(0);
  const text = dialogue?.node.text ?? '';
  const done = shown >= text.length;
  const startRef = useRef(performance.now());

  useEffect(() => {
    setShown(0);
    setSelected(0);
    startRef.current = performance.now();
    let raf = 0;
    const tick = () => {
      const n = Math.floor(((performance.now() - startRef.current) / 1000) * SPEED[settings.textSpeed]);
      setShown(Math.min(n, text.length));
      if (n < text.length) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [dialogue?.nodeId, dialogue?.dialogueId, text, settings.textSpeed]);

  const choices = dialogue?.choices ?? [];

  const proceed = useCallback(() => {
    if (!done) {
      setShown(text.length);
      startRef.current = -1e9;
      return;
    }
    if (choices.length === 0) store.advanceDialogue();
  }, [done, text.length, choices.length]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (done && choices.length) {
        if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') setSelected((i) => (i + 1) % choices.length);
        else if (e.key === 'ArrowUp' || e.key === 'z' || e.key === 'Z' || e.key === 'w' || e.key === 'W')
          setSelected((i) => (i - 1 + choices.length) % choices.length);
        else if (/^[1-9]$/.test(e.key) && Number(e.key) <= choices.length) store.chooseDialogue(choices[Number(e.key) - 1]!.index);
        else if (e.key === 'Enter' || e.key === ' ' || e.key === 'e' || e.key === 'E') store.chooseDialogue(choices[selected]!.index);
        else return;
        uiSound(['ArrowDown', 'ArrowUp', 's', 'S', 'z', 'Z', 'w', 'W'].includes(e.key) ? 'select' : 'confirm');
        e.preventDefault();
        return;
      }
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'e' || e.key === 'E') {
        e.preventDefault();
        uiSound('text');
        proceed();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [done, choices, selected, proceed]);

  if (!dialogue || !session) return null;
  const npc = session.pack.npcs.find((n) => n.id === dialogue.npcId);

  return (
    <div className="dialog-layer" data-testid="dialog">
      <div className="dialog glass" style={{ ['--accent' as string]: npc?.accent ?? '#a78bfa' }} onClick={proceed}>
        {npc && (
          <div className="dialog-portrait">
            <Portrait sprite={npc.sprite} scale={6} accent={npc.accent} />
          </div>
        )}
        <div className="dialog-body">
          <div className="dialog-name">
            {dialogue.node.speaker}
            {npc && <span className="dialog-role">{npc.role}</span>}
          </div>
          <p className="dialog-text" data-testid="dialog-text">
            {text.slice(0, shown)}
            <span className="dialog-ghost">{text.slice(shown)}</span>
          </p>
          {done && choices.length > 0 && (
            <ul className="dialog-choices" role="listbox">
              {choices.map((c, i) => (
                <li key={c.index}>
                  <button
                    className={i === selected ? 'selected' : ''}
                    onMouseEnter={() => setSelected(i)}
                    onClick={(e) => {
                      e.stopPropagation();
                      store.chooseDialogue(c.index);
                    }}
                    data-testid={`dialog-choice-${i}`}
                  >
                    <span className="choice-key">{i + 1}</span>
                    {c.choice.text}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {done && choices.length === 0 && <div className="dialog-next" aria-hidden>▼</div>}
        </div>
      </div>
    </div>
  );
}
