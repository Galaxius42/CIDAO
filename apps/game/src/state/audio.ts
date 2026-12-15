/**
 * Son : quatre bus (musique, ambiance, effets, interface) réglés par les volumes du joueur.
 *
 * Aucun fichier audio n'est encore fourni : les signaux d'interface et d'effets sont de courtes
 * synthèses (bips, accords) et les ambiances de pièce des bruits filtrés très discrets (murmure
 * de bibliothèque, ventilation du labo). Un pack audio importé pourra remplacer chaque entrée
 * sans toucher aux appels (`uiSound('select')`, `setAmbience('lab')`).
 * Le contexte audio ne démarre qu'après un geste de l'utilisateur (règle des navigateurs).
 */
import { store, type Settings } from './store';

type Bus = keyof Settings['volumes'];
export type UiSound = 'select' | 'confirm' | 'back' | 'text';
export type Sfx = 'xp' | 'quest' | 'badge' | 'error';
export type Ambience = 'library' | 'hall' | 'lab' | 'corridor' | 'outdoor' | null;

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
const buses = new Map<Bus, GainNode>();
let ambience: { kind: Ambience; nodes: AudioNode[]; gain: GainNode } | null = null;
let wantedAmbience: Ambience = null;

function applyVolumes(v: Settings['volumes']) {
  for (const [k, g] of buses) g.gain.setTargetAtTime(v[k], ctx!.currentTime, 0.05);
}

function ensure(): AudioContext | null {
  if (ctx) return ctx;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.7;
  master.connect(ctx.destination);
  for (const b of ['music', 'ambience', 'sfx', 'ui'] as Bus[]) {
    const g = ctx.createGain();
    g.connect(master);
    buses.set(b, g);
  }
  applyVolumes(store.get().settings.volumes);
  let last = store.get().settings.volumes;
  store.subscribe(() => {
    const v = store.get().settings.volumes;
    if (v !== last) applyVolumes((last = v));
  });
  return ctx;
}

/** À appeler au premier geste (clic, touche) : débloque l'audio puis reprend l'ambiance voulue. */
export function unlockAudio() {
  const c = ensure();
  if (c?.state === 'suspended') void c.resume();
  if (wantedAmbience !== (ambience?.kind ?? null)) setAmbience(wantedAmbience);
}

function tone(bus: Bus, freq: number, start: number, dur: number, type: OscillatorType = 'sine', peak = 0.25) {
  const c = ctx!;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(0, start);
  g.gain.linearRampToValueAtTime(peak, start + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  o.connect(g).connect(buses.get(bus)!);
  o.start(start);
  o.stop(start + dur + 0.02);
}

export function uiSound(kind: UiSound) {
  const c = ensure();
  if (!c || c.state !== 'running') return;
  const t = c.currentTime;
  if (kind === 'text') tone('ui', 520 + Math.random() * 60, t, 0.05, 'triangle', 0.06);
  else if (kind === 'select') tone('ui', 660, t, 0.07, 'triangle', 0.12);
  else if (kind === 'confirm') {
    tone('ui', 660, t, 0.08, 'triangle', 0.12);
    tone('ui', 990, t + 0.06, 0.12, 'triangle', 0.1);
  } else tone('ui', 440, t, 0.1, 'triangle', 0.1);
}

export function sfx(kind: Sfx) {
  const c = ensure();
  if (!c || c.state !== 'running') return;
  const t = c.currentTime;
  const arp = (notes: number[], step: number, dur: number) => notes.forEach((f, i) => tone('sfx', f, t + i * step, dur, 'sine', 0.16));
  if (kind === 'xp') arp([784, 1175], 0.07, 0.25);
  else if (kind === 'quest') arp([523, 659, 784, 1047], 0.09, 0.5);
  else if (kind === 'badge') arp([659, 831, 988, 1319], 0.08, 0.6);
  else tone('sfx', 196, t, 0.25, 'sawtooth', 0.06);
}

/** Bruit coloré en boucle (2 s) servant de base aux ambiances. */
function noiseBuffer(c: AudioContext): AudioBuffer {
  const buf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
  const d = buf.getChannelData(0);
  let b = 0;
  for (let i = 0; i < d.length; i++) {
    b = 0.98 * b + 0.02 * (Math.random() * 2 - 1); // bruit « brun » : doux, sans sifflement
    d[i] = b * 3.5;
  }
  return buf;
}

const AMBIENCE: Record<Exclude<Ambience, null>, { cutoff: number; level: number; hum?: number }> = {
  library: { cutoff: 380, level: 0.18 },
  hall: { cutoff: 700, level: 0.22 },
  lab: { cutoff: 900, level: 0.2, hum: 100 },
  corridor: { cutoff: 520, level: 0.16 },
  // Extérieur : souffle du vent et de la rivière, plus clair.
  outdoor: { cutoff: 1400, level: 0.14 },
};

/** Change l'ambiance de pièce (fondu enchaîné d'une seconde). */
export function setAmbience(kind: Ambience) {
  wantedAmbience = kind;
  const c = ctx;
  if (!c || c.state !== 'running' || ambience?.kind === kind) return;
  const old = ambience;
  if (old) {
    old.gain.gain.setTargetAtTime(0, c.currentTime, 0.3);
    setTimeout(() => old.nodes.forEach((n) => (n as AudioScheduledSourceNode).stop?.()), 1500);
  }
  ambience = null;
  if (!kind) return;
  const def = AMBIENCE[kind];
  // Ambiance inconnue (carte éditée à la main) : silence plutôt qu'une erreur dans la boucle de jeu.
  if (!def) return;
  const gain = c.createGain();
  gain.gain.value = 0;
  gain.connect(buses.get('ambience')!);
  const src = c.createBufferSource();
  src.buffer = noiseBuffer(c);
  src.loop = true;
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = def.cutoff;
  src.connect(lp).connect(gain);
  src.start();
  const nodes: AudioNode[] = [src];
  if (def.hum) {
    const o = c.createOscillator();
    const hg = c.createGain();
    o.frequency.value = def.hum;
    hg.gain.value = 0.012;
    o.connect(hg).connect(gain);
    o.start();
    nodes.push(o);
  }
  gain.gain.setTargetAtTime(def.level, c.currentTime, 0.4);
  ambience = { kind, nodes, gain };
}
