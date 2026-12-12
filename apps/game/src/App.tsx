import { useEffect } from 'react';
import { PhaserGame } from './PhaserGame';
import { store } from './state/store';
import { useStore } from './state/useStore';
import { fetchPack } from './state/content';
import { MainMenu } from './ui/MainMenu';
import { Hud } from './ui/Hud';
import { DialogBox } from './ui/DialogBox';
import { AtomBuilderPanel } from './ui/AtomBuilderPanel';
import { PauseMenu } from './ui/PauseMenu';
import { Toasts } from './ui/Toasts';
import { LoadingScreen } from './ui/LoadingScreen';

export function App() {
  const s = useStore();

  useEffect(() => {
    fetchPack()
      .then((pack) => store.packLoaded(pack))
      .catch((e: unknown) => store.packFailed(e instanceof Error ? e.message : String(e)));
  }, []);

  return (
    <div className="app">
      {s.pack && <PhaserGame />}
      {s.screen === 'loading' && <LoadingScreen error={s.loadError} />}
      {s.screen === 'menu' && <MainMenu />}
      {s.screen === 'playing' && !s.minigame && <Hud />}
      {s.dialogue && <DialogBox />}
      {s.minigame && <AtomBuilderPanel />}
      {s.paused && <PauseMenu />}
      <Toasts />
    </div>
  );
}
