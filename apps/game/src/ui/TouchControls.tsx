import { useEffect, useRef, useState } from 'react';
import { store } from '../state/store';
import { touchInput } from '../state/touch';

const RADIUS = 52;
const DEADZONE = 0.18;

/** Joystick virtuel + boutons « Parler » et « Menu » pour les écrans tactiles. */
export function TouchControls({ prompt }: { prompt: string | null }) {
  const baseRef = useRef<HTMLDivElement>(null);
  const pointerId = useRef<number | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });

  useEffect(() => () => reset(), []);

  function reset() {
    pointerId.current = null;
    touchInput.x = 0;
    touchInput.y = 0;
    setKnob({ x: 0, y: 0 });
  }

  function move(e: React.PointerEvent) {
    const base = baseRef.current;
    if (!base || e.pointerId !== pointerId.current) return;
    const r = base.getBoundingClientRect();
    let dx = e.clientX - (r.left + r.width / 2);
    let dy = e.clientY - (r.top + r.height / 2);
    const d = Math.hypot(dx, dy);
    if (d > RADIUS) {
      dx = (dx / d) * RADIUS;
      dy = (dy / d) * RADIUS;
    }
    setKnob({ x: dx, y: dy });
    const nx = dx / RADIUS;
    const ny = dy / RADIUS;
    const inZone = Math.hypot(nx, ny) < DEADZONE;
    touchInput.x = inZone ? 0 : nx;
    touchInput.y = inZone ? 0 : ny;
  }

  return (
    <div className="touch-controls" data-testid="touch-controls">
      <div
        ref={baseRef}
        className="touch-stick"
        data-testid="touch-stick"
        onPointerDown={(e) => {
          e.preventDefault();
          pointerId.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          move(e);
        }}
        onPointerMove={move}
        onPointerUp={reset}
        onPointerCancel={reset}
        onLostPointerCapture={reset}
      >
        <div className="touch-knob" style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }} />
      </div>

      <button
        className={`touch-btn touch-action ${prompt ? 'ready' : ''}`}
        data-testid="touch-interact"
        aria-label={prompt ?? 'Interagir'}
        onPointerDown={(e) => {
          e.preventDefault();
          touchInput.interact = true;
        }}
      >
        {prompt ? 'Parler' : 'A'}
      </button>
      <button className="touch-btn touch-menu" data-testid="touch-menu" aria-label="Menu" onClick={() => store.setPaused(true)}>
        ☰
      </button>
    </div>
  );
}
