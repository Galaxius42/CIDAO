import { useEffect, useMemo, useState } from 'react';
import { classCodeSchema, levelFromXp, pseudoSchema } from '@elementa/core';
import { store } from '../state/store';
import { useStore } from '../state/useStore';
import { deleteLocalSave, loadLocalSave } from '../state/saves';
import { AtomLogo } from './LoadingScreen';
import { checkClass, live } from '../state/live';
import { ART_PACKS, art } from '../state/art';

const STUDIO_URL: string = import.meta.env.VITE_STUDIO_URL ?? 'http://localhost:5174';

type Panel = 'main' | 'new' | 'class' | 'settings' | 'credits';

/** Lien d'invitation du studio : `?classe=ABC234` ouvre directement le formulaire. */
const invitedCode = new URLSearchParams(location.search).get('classe') ?? '';

function formatDuration(sec: number) {
  const m = Math.floor(sec / 60);
  return m < 1 ? "moins d'une minute" : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
}

export function MainMenu() {
  const { pack } = useStore();
  const [panel, setPanel] = useState<Panel>(invitedCode ? 'class' : 'main');
  const [name, setName] = useState('');
  const save = useMemo(() => loadLocalSave(), [panel]);
  const [code, setCode] = useState(invitedCode.toUpperCase());
  const [pseudo, setPseudo] = useState('');
  const [classError, setClassError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);

  const joinClass = async () => {
    const c = classCodeSchema.safeParse(code);
    if (!c.success) return setClassError('Le code de classe compte 6 caractères (lettres et chiffres).');
    const p = pseudoSchema.safeParse(pseudo || save?.player.name || '');
    if (!p.success) return setClassError(`Pseudo : ${p.error.issues[0]?.message ?? 'invalide'}.`);
    setJoining(true);
    setClassError(null);
    const info = await checkClass(c.data);
    setJoining(false);
    if ('error' in info) return setClassError(info.error);
    // Ta progression te suit : on reprend la sauvegarde s'il y en a une.
    store.startSession(save, p.data);
    live.join(c.data, p.data, info.title);
  };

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
            <button className="btn" onClick={() => setPanel('class')} data-testid="menu-class">
              <span>Jouer avec ma classe</span>
              <small>Code donné par ton enseignant·e</small>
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

        {panel === 'class' && (
          <form
            className="menu-form"
            onSubmit={(e) => {
              e.preventDefault();
              void joinClass();
            }}
          >
            <h2>Jouer avec ma classe</h2>
            <label htmlFor="class-code">Code de la classe</label>
            <input
              id="class-code"
              className="code-input"
              autoFocus={!invitedCode}
              maxLength={6}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              placeholder="ABC234"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              data-testid="class-code"
            />
            <label htmlFor="class-pseudo">Ton pseudo</label>
            <input
              id="class-pseudo"
              autoFocus={!!invitedCode}
              maxLength={16}
              placeholder={save?.player.name ?? 'Prénom ou surnom'}
              value={pseudo}
              onChange={(e) => setPseudo(e.target.value)}
              data-testid="class-pseudo"
            />
            <p className="note">Pas de nom de famille : ton prénom ou un surnom suffit. Tes camarades verront ce pseudo.</p>
            {save && <p className="note">Ta partie de {save.player.name} continue avec la classe.</p>}
            {classError && <p className="warn" role="alert" data-testid="class-error">{classError}</p>}
            <div className="menu-row">
              <button type="button" className="btn ghost" onClick={() => setPanel('main')}>Retour</button>
              <button type="submit" className="btn primary" disabled={joining} data-testid="class-join">
                {joining ? 'Connexion…' : 'Rejoindre'}
              </button>
            </div>
          </form>
        )}

        {panel === 'settings' && <SettingsPanel onBack={() => setPanel('main')} />}

        {panel === 'credits' && (
          <div className="menu-form credits">
            <h2>Crédits</h2>
            <p>ELEMENTA — vertical slice v0.1.</p>
            <h3 className="credits-h3">Graphismes — {art().chain[0]?.title}</h3>
            <ul data-testid="art-credits">
              {art()
                .chain.flatMap((p) => p.sources)
                .filter((src, i, all) => all.findIndex((x) => x.id === src.id) === i)
                .map((src) => (
                  <li key={src.id}>
                    <strong>{src.title}</strong> — {src.authors.slice(0, 4).join(', ')}
                    {src.authors.length > 4 ? ' et al.' : ''} ({src.licenses.join(' / ')})
                    {src.urls[0] && (
                      <>
                        {' '}
                        <a href={src.urls[0]} target="_blank" rel="noreferrer">source</a>
                      </>
                    )}
                  </li>
                ))}
            </ul>
            <h3 className="credits-h3">Logiciels</h3>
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

const VOLUME_LABELS = { music: 'Musique', ambience: 'Ambiance', sfx: 'Effets sonores', ui: 'Interface' } as const;

export function SettingsPanel({ onBack, inGame = false }: { onBack: () => void; inGame?: boolean }) {
  const { settings } = useStore();
  const fromUrl = new URLSearchParams(location.search).has('art');
  return (
    <div className="menu-form settings">
      <h2>Paramètres</h2>
      <label htmlFor="art-pack">Style graphique</label>
      <select
        id="art-pack"
        data-testid="art-pack"
        value={art().id}
        disabled={fromUrl}
        onChange={(e) => {
          store.updateSettings({ artPack: e.target.value });
          store.save();
          location.reload();
        }}
      >
        {ART_PACKS.map((p) => (
          <option key={p.id} value={p.id}>
            {p.label}
          </option>
        ))}
        {!ART_PACKS.some((p) => p.id === art().id) && <option value={art().id}>{art().chain[0]?.title ?? art().id}</option>}
      </select>
      {fromUrl && <p className="note">Imposé par l’adresse (?art=…).</p>}
      <label htmlFor="quality">Qualité graphique</label>
      <select id="quality" data-testid="quality" value={settings.quality} onChange={(e) => store.updateSettings({ quality: e.target.value as typeof settings.quality })}>
        <option value="economy">Économie — sans lumières ni particules</option>
        <option value="standard">Standard — lumières des pièces</option>
        <option value="high">Élevée — lumières et post-traitement</option>
      </select>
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
      <label htmlFor="text-scale">Taille du texte</label>
      <select id="text-scale" data-testid="text-scale" value={String(settings.textScale)} onChange={(e) => store.updateSettings({ textScale: Number(e.target.value) })}>
        <option value="1">Normale</option>
        <option value="1.15">Grande</option>
        <option value="1.3">Très grande</option>
      </select>
      <label className="toggle">
        <input type="checkbox" checked={settings.reducedMotion} onChange={(e) => store.updateSettings({ reducedMotion: e.target.checked })} />
        <span>Réduire les mouvements (animations, scintillements, particules)</span>
      </label>
      <fieldset className="volumes">
        <legend>Volumes</legend>
        {(Object.keys(VOLUME_LABELS) as (keyof typeof VOLUME_LABELS)[]).map((k) => (
          <label key={k}>
            <span>{VOLUME_LABELS[k]}</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.volumes[k]}
              aria-valuetext={`${Math.round(settings.volumes[k] * 100)} %`}
              onChange={(e) => store.updateSettings({ volumes: { ...settings.volumes, [k]: Number(e.target.value) } })}
            />
            <output>{Math.round(settings.volumes[k] * 100)}</output>
          </label>
        ))}
      </fieldset>
      <button className="btn ghost" onClick={onBack}>Retour</button>
    </div>
  );
}
