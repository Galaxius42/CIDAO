import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert, Box, Button, Card, CardContent, Chip, IconButton, LinearProgress, MenuItem, Table, TableBody, TableCell, TableContainer,
  TableHead, TableRow, TextField, Tooltip,
} from '@mui/material';
import CopyIcon from '@mui/icons-material/ContentCopyRounded';
import { elementBySymbol, type ContentPack, type LiveChallenge, type LivePlayer, type LiveResult, type ServerMessage } from '@elementa/core';
import { Stack, Typography } from '../components/layout';
import { api, ApiError, liveSocketUrl, PACK_ID, type LiveSession } from '../api';

const GAME_URL: string = import.meta.env.VITE_GAME_URL ?? 'http://localhost:5173';
const STORAGE_KEY = 'elementa:studio:live';

interface Row extends LivePlayer {
  lastEmote: { id: string; at: number } | null;
}

function loadSession(): LiveSession | null {
  try {
    return JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? 'null') as LiveSession | null;
  } catch {
    return null;
  }
}

function zoneLabel(zone: string | null) {
  return zone ? zone.replace(/-/g, ' ') : '—';
}

function since(at: number, now: number) {
  const s = Math.max(0, Math.round((now - at) / 1000));
  return s < 60 ? `il y a ${s} s` : `il y a ${Math.round(s / 60)} min`;
}

/** Cibles d'un mini-jeu, pour le choix du défi. */
function targetsOf(pack: ContentPack | null, minigameId: string): { key: string; label: string }[] {
  const mg = pack?.minigames[minigameId];
  if (!mg) return [];
  return mg.type === 'equation-balancer'
    ? mg.targets.map((t) => ({ key: t.id, label: t.label }))
    : mg.targets.map((t) => ({ key: t.symbol, label: `${elementBySymbol(t.symbol)?.name ?? 'Atome'} (${t.symbol})` }));
}

export function LiveClass() {
  const [session, setSession] = useState<LiveSession | null>(loadSession);
  const [title, setTitle] = useState('4e B — Les atomes');
  const [pack, setPack] = useState<ContentPack | null>(null);
  const [rows, setRows] = useState<Map<string, Row>>(new Map());
  const [challenge, setChallenge] = useState<LiveChallenge | null>(null);
  const [results, setResults] = useState<Map<string, LiveResult>>(new Map());
  const [feed, setFeed] = useState<{ pseudo: string; emote: string; at: number }[]>([]);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [minigameId, setMinigameId] = useState('');
  const [target, setTarget] = useState('');
  const [now, setNow] = useState(() => Date.now());
  const socket = useRef<WebSocket | null>(null);
  const rowsRef = useRef(rows);
  rowsRef.current = rows;

  useEffect(() => {
    api.pack(PACK_ID).then((p) => {
      setPack(p);
      const first = Object.values(p.minigames)[0];
      if (first) {
        setMinigameId(first.id);
        setTarget(targetsOf(p, first.id)[0]?.key ?? '');
      }
    }).catch(() => setError('Contenu indisponible.'));
    const t = window.setInterval(() => setNow(Date.now()), 5000);
    return () => window.clearInterval(t);
  }, []);

  const onMessage = useCallback((msg: ServerMessage) => {
    const upsert = (p: LivePlayer, patch: Partial<Row> = {}) =>
      setRows((prev) => new Map(prev).set(p.id, { ...(prev.get(p.id) ?? { lastEmote: null }), ...p, ...patch }));
    switch (msg.t) {
      case 'welcome':
        setRows(new Map(msg.players.map((p) => [p.id, { ...p, lastEmote: null }])));
        setChallenge(msg.challenge);
        setResults(new Map(msg.results.map((r) => [r.playerId, r])));
        break;
      case 'join':
        upsert(msg.player, { connected: true });
        break;
      case 'leave':
        setRows((prev) => {
          const next = new Map(prev);
          const r = next.get(msg.id);
          if (msg.removed) next.delete(msg.id);
          else if (r) next.set(msg.id, { ...r, connected: false });
          return next;
        });
        break;
      case 'zone': {
        const r = rowsRef.current.get(msg.id);
        if (r) upsert(r, { zone: msg.zone });
        break;
      }
      case 'emote': {
        const r = rowsRef.current.get(msg.id);
        if (!r) break;
        const at = Date.now();
        upsert(r, { lastEmote: { id: msg.emote, at } });
        setFeed((f) => [{ pseudo: r.pseudo, emote: msg.emote, at }, ...f].slice(0, 8));
        break;
      }
      case 'challenge':
        setChallenge(msg.challenge);
        if (msg.challenge) setResults(new Map());
        break;
      case 'result':
        setResults((prev) => new Map(prev).set(msg.result.playerId, msg.result));
        break;
      case 'closed':
        sessionStorage.removeItem(STORAGE_KEY);
        setSession(null);
        break;
      case 'error':
        setError(msg.message);
        break;
      default:
        break;
    }
  }, []);

  // Connexion enseignant·e (reconnexion automatique tant que la classe est ouverte).
  useEffect(() => {
    if (!session) return;
    let stopped = false;
    let timer: number | undefined;
    const open = () => {
      const ws = new WebSocket(liveSocketUrl(session.code, { role: 'teacher', key: session.teacherKey }));
      socket.current = ws;
      ws.addEventListener('open', () => {
        setConnected(true);
        setError(null);
      });
      ws.addEventListener('message', (e) => onMessage(JSON.parse(String(e.data)) as ServerMessage));
      ws.addEventListener('close', (e) => {
        setConnected(false);
        if (stopped) return;
        if (e.code === 4000) {
          // Refus (classe expirée, clé invalide) : on oublie la session.
          sessionStorage.removeItem(STORAGE_KEY);
          setSession(null);
          return;
        }
        timer = window.setTimeout(open, 2000);
      });
    };
    open();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      socket.current?.close();
      socket.current = null;
    };
  }, [session, onMessage]);

  const send = (msg: unknown) => socket.current?.readyState === WebSocket.OPEN && socket.current.send(JSON.stringify(msg));

  const create = async () => {
    setError(null);
    try {
      const s = await api.createLive(PACK_ID, title);
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(s));
      setRows(new Map());
      setResults(new Map());
      setFeed([]);
      setSession(s);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const close = async () => {
    if (!session) return;
    try {
      await api.closeLive(session.code, session.teacherKey);
    } catch (e) {
      // Classe déjà expirée (404) : rien à fermer ; sinon on garde la session et on prévient.
      if (!(e instanceof ApiError && e.status === 404)) return setError(e instanceof Error ? e.message : String(e));
    }
    sessionStorage.removeItem(STORAGE_KEY);
    setSession(null);
  };

  const emotes = useMemo(() => new Map((pack?.emotes ?? []).map((e) => [e.id, e])), [pack]);
  const list = [...rows.values()].sort((a, b) => Number(b.connected) - Number(a.connected) || a.pseudo.localeCompare(b.pseudo));
  const online = list.filter((r) => r.connected).length;
  const succeeded = [...results.values()].filter((r) => r.success).length;
  const joinUrl = session ? `${GAME_URL.replace(/\/$/, '')}/?classe=${session.code}` : '';
  const challengeTitle = challenge
    ? `${pack?.minigames[challenge.minigameId]?.title ?? challenge.minigameId} — ${targetsOf(pack, challenge.minigameId).find((t) => t.key === challenge.target)?.label ?? challenge.target}`
    : '';

  if (!session) {
    return (
      <Stack gap={2} sx={{ maxWidth: 720 }}>
        <Typography variant="h4" fontWeight={700}>Classe en direct</Typography>
        <Typography color="text.secondary">
          Les élèves rejoignent l'académie avec un code, se voient dans le jeu et communiquent par réactions prédéfinies
          (pas de discussion libre). Vous suivez qui est connecté, où, et lancez des défis tirés des mini-jeux.
        </Typography>
        <Card>
          <CardContent>
            <Stack direction="row" gap={2} alignItems="center" flexWrap="wrap">
              <TextField
                label="Nom de la séance"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                slotProps={{ htmlInput: { maxLength: 60, 'data-testid': 'live-title' } }}
                sx={{ flex: '1 1 280px' }}
              />
              <Button variant="contained" size="large" onClick={() => void create()} disabled={!title.trim()} data-testid="live-create">
                Ouvrir la classe
              </Button>
            </Stack>
          </CardContent>
        </Card>
        {error && <Alert severity="error">{error}</Alert>}
        <Alert severity="info">
          Aucune donnée personnelle n'est demandée : un pseudo suffit. La séance n'est pas enregistrée et se ferme
          après 30 minutes sans personne.
        </Alert>
      </Stack>
    );
  }

  return (
    <Stack gap={2}>
      <Stack direction="row" alignItems="center" gap={2} flexWrap="wrap">
        <Typography variant="h4" fontWeight={700} sx={{ flex: 1 }}>{session.title}</Typography>
        <Chip color={connected ? 'success' : 'warning'} label={connected ? 'Connecté' : 'Connexion…'} />
        <Button color="error" variant="outlined" onClick={() => void close()} data-testid="live-close">Fermer la classe</Button>
      </Stack>
      {error && <Alert severity="warning" onClose={() => setError(null)}>{error}</Alert>}

      <Stack direction={{ xs: 'column', md: 'row' }} gap={2} alignItems="stretch">
        <Card sx={{ flex: '1 1 0', background: 'linear-gradient(135deg,#2a1d55,#4b2f96)', color: '#fff' }}>
          <CardContent>
            <Typography sx={{ opacity: 0.8 }}>Code à donner aux élèves</Typography>
            <Typography sx={{ fontFamily: '"Pixelify Sans"', fontSize: 56, letterSpacing: 10, lineHeight: 1.2 }} data-testid="live-code">
              {session.code}
            </Typography>
            <Stack direction="row" alignItems="center" gap={1}>
              <Typography variant="body2" sx={{ opacity: 0.85, wordBreak: 'break-all' }}>{joinUrl}</Typography>
              <Tooltip title="Copier le lien">
                <IconButton size="small" sx={{ color: '#fff' }} onClick={() => void navigator.clipboard?.writeText(joinUrl)}>
                  <CopyIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            </Stack>
            <Typography variant="h6" sx={{ mt: 1 }} data-testid="live-online">{online} élève{online > 1 ? 's' : ''} en ligne</Typography>
          </CardContent>
        </Card>

        <Card sx={{ flex: '1.3 1 0' }}>
          <CardContent>
            <Typography variant="h6" gutterBottom>Défi de la classe</Typography>
            {challenge ? (
              <Stack gap={1}>
                <Typography fontWeight={600} data-testid="live-challenge-title">{challengeTitle}</Typography>
                <LinearProgress variant="determinate" value={rows.size ? (succeeded / rows.size) * 100 : 0} sx={{ height: 10, borderRadius: 5 }} />
                <Typography color="text.secondary" data-testid="live-challenge-progress">
                  {succeeded} / {rows.size} ont réussi
                </Typography>
                <Box>
                  <Button variant="outlined" onClick={() => send({ t: 'stop-challenge' })} data-testid="live-challenge-stop">Arrêter le défi</Button>
                </Box>
              </Stack>
            ) : (
              <Stack direction="row" gap={1.5} flexWrap="wrap" alignItems="center">
                <TextField
                  select
                  size="small"
                  label="Mini-jeu"
                  value={minigameId}
                  onChange={(e) => {
                    setMinigameId(e.target.value);
                    setTarget(targetsOf(pack, e.target.value)[0]?.key ?? '');
                  }}
                  sx={{ minWidth: 220 }}
                  slotProps={{ select: { SelectDisplayProps: { 'data-testid': 'live-minigame' } as object } }}
                >
                  {Object.values(pack?.minigames ?? {}).map((m) => (
                    <MenuItem key={m.id} value={m.id}>{m.title}</MenuItem>
                  ))}
                </TextField>
                <TextField
                  select
                  size="small"
                  label="Cible"
                  value={target}
                  onChange={(e) => setTarget(e.target.value)}
                  sx={{ minWidth: 220 }}
                  slotProps={{ select: { SelectDisplayProps: { 'data-testid': 'live-target' } as object } }}
                >
                  {targetsOf(pack, minigameId).map((t) => (
                    <MenuItem key={t.key} value={t.key} data-testid={`live-target-${t.key}`}>{t.label}</MenuItem>
                  ))}
                </TextField>
                <Button variant="contained" disabled={!connected || !target} onClick={() => send({ t: 'challenge', minigameId, target })} data-testid="live-challenge-start">
                  Lancer le défi
                </Button>
              </Stack>
            )}
            <Typography variant="subtitle2" sx={{ mt: 2 }}>Réactions récentes</Typography>
            {feed.length === 0 ? (
              <Typography variant="body2" color="text.secondary">Aucune pour l'instant.</Typography>
            ) : (
              <Stack direction="row" gap={1} flexWrap="wrap" sx={{ mt: 0.5 }} data-testid="live-feed">
                {feed.map((f) => (
                  <Chip key={`${f.at}-${f.pseudo}`} size="small" label={`${emotes.get(f.emote)?.icon ?? ''} ${f.pseudo} · ${emotes.get(f.emote)?.label ?? f.emote}`} />
                ))}
              </Stack>
            )}
          </CardContent>
        </Card>
      </Stack>

      <Card>
        <TableContainer>
          <Table size="small" data-testid="live-roster">
            <TableHead>
              <TableRow>
                <TableCell>Élève</TableCell>
                <TableCell>État</TableCell>
                <TableCell>Lieu</TableCell>
                <TableCell>Dernière réaction</TableCell>
                <TableCell>Défi</TableCell>
                <TableCell align="right" />
              </TableRow>
            </TableHead>
            <TableBody>
              {list.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6}>
                    <Typography color="text.secondary" sx={{ py: 2, textAlign: 'center' }}>
                      En attente des élèves… Ils choisissent « Jouer avec ma classe » dans le jeu et saisissent le code.
                    </Typography>
                  </TableCell>
                </TableRow>
              )}
              {list.map((r) => {
                const res = challenge ? results.get(r.id) : undefined;
                const emote = r.lastEmote ? emotes.get(r.lastEmote.id) : undefined;
                return (
                  <TableRow key={r.id} data-testid={`live-row-${r.pseudo}`} sx={{ opacity: r.connected ? 1 : 0.55 }}>
                    <TableCell sx={{ fontWeight: 600 }}>{r.pseudo}</TableCell>
                    <TableCell>
                      <Chip size="small" color={r.connected ? 'success' : 'default'} label={r.connected ? 'en ligne' : 'déconnecté·e'} />
                    </TableCell>
                    <TableCell sx={{ textTransform: 'capitalize' }}>{zoneLabel(r.zone)}</TableCell>
                    <TableCell>{emote && r.lastEmote ? `${emote.icon} ${emote.label} (${since(r.lastEmote.at, now)})` : '—'}</TableCell>
                    <TableCell data-testid={`live-result-${r.pseudo}`}>
                      {!challenge ? '—' : !res ? 'en cours…' : res.success ? `✔ réussi (${res.attempts} essai${res.attempts > 1 ? 's' : ''})` : `✖ ${res.attempts} essai${res.attempts > 1 ? 's' : ''}`}
                    </TableCell>
                    <TableCell align="right">
                      <Button
                        size="small"
                        color="error"
                        onClick={() => {
                          if (window.confirm(`Retirer ${r.pseudo} de la classe ?`)) send({ t: 'kick', playerId: r.id });
                        }}
                      >
                        Retirer
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      </Card>
    </Stack>
  );
}
