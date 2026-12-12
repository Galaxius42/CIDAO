import { useEffect, useMemo, useState } from 'react';
import { levelFromXp } from '@elementa/core';
import { store } from '../state/store';
import { useStore } from '../state/useStore';
import { deleteLocalSave, loadLocalSave } from '../state/saves';
import { AtomLogo } from './LoadingScreen';

const STUDIO_URL: string = import.meta.env.VITE_STUDIO_URL ?? 'http://localhost:5174';

type Panel = 'main' | 'new' | 'settings' | 'credits';

function formatDuration(sec: number) {
  const m = Math.floor(sec / 60);
  return m < 1 ? "moins d'une minute" : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
}

export function MainMenu() {
  const { pack } = useStore();
  const [panel, setPanel] = useState<Panel>('main');
  const [name, setName] = useState('');
  const save = useMemo(() => loadLocalSave(), [panel]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && panel !== 'main') setPanel('main');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [panel]);

  const start = () => {
    deleteLocalSave();
    store.startSession(null, name.trim() || 'Élève');
  };

  return (
    <div className="screen menu">
      <div className="menu-vignette" />
      <header className="menu-brand">
        <AtomLogo size={84} />
        <h1 className="logo-title">ELEMENTA</h1>
        <p className="logo-sub">L'Académie des éléments</p>
      </header>

      <div className="menu-card glass">
        {panel === 'main' && (
          <nav className="menu-buttons" aria-label="Menu principal">
            {save && (
              <button className="btn primary" autoFocus onClick={() => store.startSession(save)} data-testid="menu-continue">
                <span>Continuer</span>
                <small>
                  {save.player.name} · Niv. {levelFromXp(save.xp).level} · {formatDuration(save.playTimeSec)}
                </small>
              </button>
            )}
            <button className={`btn ${save ? '' : 'primary'}`} autoFocus={!save} onClick={() => setPanel('new')} data-testid="menu-new">
              <span>Nouvelle partie</span>
              {pack && <small>{pack.manifest.title}</small>}
            </button>
            <a className="btn" href={STUDIO_URL} target="_blank" rel="noreferrer">
              <span>Studio enseignant</span>
              <small>Suivi de classe et création de contenus</small>
            </a>
            <div className="menu-row">
              <button className="btn ghost" onClick={() => setPanel('settings')}>Paramètres</button>
              <button className="btn ghost" onClick={() => setPanel('credits')}>Crédits</button>
            </div>
          </nav>
        )}

        {panel === 'new' && (
          <form
            className="menu-form"
            onSubmit={(e) => {
              e.preventDefault();
              start();
            }}
          >
            <h2>Nouvelle partie</h2>
            {save && <p className="warn">Ta sauvegarde actuelle ({save.player.name}) sera remplacée.</p>}
            <label htmlFor="player-name">Comment t'appelles-tu ?</label>
            <input
              id="player-name"
              autoFocus
              maxLength={16}
              placeholder="Élève"
              value={name}
              onChange={(e) => setName(e.target.value)}
              data-testid="player-name"
            />
            <div className="menu-row">
              <button type="button" className="btn ghost" onClick={() => setPanel('main')}>Retour</button>
              <button type="submit" className="btn primary" data-testid="start-game">Entrer dans l'académie</button>
            </div>
          </form>
        )}

        {panel === 'settings' && <SettingsPanel onBack={() => setPanel('main')} />}

        {panel === 'credits' && (
          <div className="menu-form credits">
            <h2>Crédits</h2>
            <p>ELEMENTA — vertical slice v0.1. Art pixel original généré par les outils du projet.</p>
            <ul>
              <li><strong>Phaser 4</strong> — moteur de jeu (MIT)</li>
              <li><strong>React</strong> & <strong>Vite</strong> — interfaces et outillage (MIT)</li>
              <li><strong>Tiled</strong> — format de carte .tmj</li>
              <li><strong>Pixelify Sans</strong> & <strong>Inter</strong> — polices (SIL OFL 1.1)</li>
              <li><strong>Zod</strong> — validation du contenu (MIT)</li>
            </ul>
            <button className="btn ghost" onClick={() => setPanel('main')}>Retour</button>
          </div>
        )}
      </div>

      <footer className="menu-footer">
        <span>Chimie · Collège & Lycée</span>
        <span>v0.1 — démonstration</span>
      </footer>
    </div>
  );
}

export function SettingsPanel({ onBack, inGame = false }: { onBack: () => void; inGame?: boolean }) {
  const { settings } = useStore();
  return (
    <div className="menu-form">
      <h2>Paramètres</h2>
      <label className="toggle">
        <input type="checkbox" checked={settings.effects} onChange={(e) => store.updateSettings({ effects: e.target.checked })} />
        <span>Effets visuels (lumières, relief, halos, particules)</span>
      </label>
      {inGame && <p className="note">Appliqué au prochain chargement de la carte.</p>}
      <label htmlFor="text-speed">Vitesse du texte</label>
      <select
        id="text-speed"
        value={settings.textSpeed}
        onChange={(e) => store.updateSettings({ textSpeed: e.target.value as typeof settings.textSpeed })}
      >
        <option value="slow">Lente</option>
        <option value="normal">Normale</option>
        <option value="fast">Rapide</option>
      </select>
      <button className="btn ghost" onClick={onBack}>Retour</button>
    </div>
  );
}
