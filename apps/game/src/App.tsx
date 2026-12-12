import { useEffect } from 'react';
import { PhaserGame } from './PhaserGame';
import { store } from './state/store';
import { useStore } from './state/useStore';
import { fetchPack } from './state/content';
import { loadArt, requestedArtPack } from './state/art';
import { MainMenu } from './ui/MainMenu';
import { Hud } from './ui/Hud';
import { DialogBox } from './ui/DialogBox';
import { AtomBuilderPanel } from './ui/AtomBuilderPanel';
import { ReactionPanel } from './ui/ReactionPanel';
import { LabPanel } from './ui/labs/LabPanel';
import { PauseMenu } from './ui/PauseMenu';
import { Toasts } from './ui/Toasts';
import { LiveHud } from './ui/LiveHud';
import { LoadingScreen } from './ui/LoadingScreen';
import { unlockAudio } from './state/audio';

export function App() {
  const s = useStore();

  useEffect(() => {
    Promise.all([fetchPack(), loadArt(requestedArtPack(store.get().settings.artPack))])
      .then(([pack]) => store.packLoaded(pack))
      .catch((e: unknown) => store.packFailed(e instanceof Error ? e.message : String(e)));
  }, []);

  // Le son ne démarre qu'après un geste de l'utilisateur (règle des navigateurs).
  useEffect(() => {
    const unlock = () => unlockAudio();
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  useEffect(() => {
    document.documentElement.style.setProperty('--text-scale', String(s.settings.textScale));
    document.documentElement.dataset.reducedMotion = String(s.settings.reducedMotion);
  }, [s.settings.textScale, s.settings.reducedMotion]);

  return (
    <div className={`app ${s.minigame || s.reaction || s.lab ? 'minigame-open' : ''} ${s.live ? 'live-on' : ''}`}>
      {s.pack && <PhaserGame />}
      {s.screen === 'loading' && <LoadingScreen error={s.loadError} />}
      {s.screen === 'menu' && <MainMenu />}
      {s.screen === 'playing' && !s.minigame && !s.reaction && !s.lab && <Hud />}
      {s.screen === 'playing' && !s.minigame && !s.reaction && !s.lab && <LiveHud />}
      {s.dialogue && <DialogBox />}
      {s.minigame && <AtomBuilderPanel />}
      {s.reaction && <ReactionPanel />}
      {s.lab && <LabPanel />}
      {s.paused && <PauseMenu />}
      <Toasts />
    </div>
  );
}
