export function LoadingScreen({ error }: { error: string | null }) {
  return (
    <div className="screen loading" role="status">
      <AtomLogo size={96} />
      {error ? (
        <div className="error-box">
          <h2>Contenu introuvable ou invalide</h2>
          <pre>{error}</pre>
        </div>
      ) : (
        <p className="pixel">Chargement de l'académie…</p>
      )}
    </div>
  );
}

export function AtomLogo({ size = 64 }: { size?: number }) {
  return (
    <svg className="atom-logo" width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <radialGradient id="core" cx="50%" cy="45%" r="50%">
          <stop offset="0%" stopColor="#fff4c2" />
          <stop offset="100%" stopColor="#ffb02e" />
        </radialGradient>
      </defs>
      <circle cx="32" cy="32" r="6" fill="url(#core)" />
      {[0, 60, -60].map((rot, i) => (
        <g key={rot} transform={`rotate(${rot} 32 32)`}>
          <ellipse cx="32" cy="32" rx="26" ry="9.5" fill="none" stroke={['#4ee8ff', '#a78bfa', '#f472b6'][i]} strokeWidth="2.4" />
          <circle className={`electron e${i}`} r="3" fill={['#4ee8ff', '#a78bfa', '#f472b6'][i]}>
            <animateMotion dur={`${2.4 + i * 0.7}s`} repeatCount="indefinite" path="M58,32 a26,9.5 0 1,1 -52,0 a26,9.5 0 1,1 52,0" />
          </circle>
        </g>
      ))}
    </svg>
  );
}
