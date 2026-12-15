import { useEffect, useState } from 'react';
import {
  Alert, AppBar, Box, Chip, Drawer, List, ListItemButton, ListItemIcon, ListItemText, Toolbar, Typography,
} from '@mui/material';
import DashboardIcon from '@mui/icons-material/SpaceDashboardRounded';
import LibraryIcon from '@mui/icons-material/AutoStoriesRounded';
import PlayIcon from '@mui/icons-material/SportsEsportsRounded';
import LiveIcon from '@mui/icons-material/GroupsRounded';
import WorldIcon from '@mui/icons-material/PublicRounded';
import MapIcon from '@mui/icons-material/MapRounded';
import { useHashRoute } from './useHashRoute';
import { api, GAME_URL } from './api';
import { Dashboard } from './pages/Dashboard';
import { ContentLibrary } from './pages/ContentLibrary';
import { DialogueEditor } from './pages/DialogueEditor';
import { MinigameEditor } from './pages/MinigameEditor';
import { LiveClass } from './pages/LiveClass';
import { WorldPage } from './pages/WorldPage';
import { NpcEditor } from './pages/NpcEditor';
import { QuestEditor } from './pages/QuestEditor';
import { MapEditor } from './pages/map/MapEditor';

const DRAWER = 248;

export function App() {
  const [route, go] = useHashRoute();
  const [storage, setStorage] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);
  const page = route[0] ?? 'dashboard';

  useEffect(() => {
    api.health().then((h) => setStorage(h.storage)).catch(() => setOffline(true));
  }, []);

  const nav = [
    { id: 'dashboard', label: 'Tableau de bord', icon: <DashboardIcon /> },
    { id: 'live', label: 'Classe en direct', icon: <LiveIcon /> },
    { id: 'content', label: 'Contenus pédagogiques', icon: <LibraryIcon /> },
    { id: 'world', label: 'Monde : personnages et quêtes', icon: <WorldIcon /> },
    { id: 'map', label: 'Carte : placement', icon: <MapIcon /> },
  ];

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh' }}>
      <AppBar position="fixed" elevation={0} sx={{ zIndex: (t) => t.zIndex.drawer + 1, background: 'linear-gradient(90deg,#2a1d55,#4b2f96)' }}>
        <Toolbar sx={{ gap: 2 }}>
          <Typography sx={{ fontFamily: '"Pixelify Sans"', fontSize: 26, letterSpacing: 3 }}>ELEMENTA</Typography>
          <Typography sx={{ opacity: 0.75 }}>Studio enseignant</Typography>
          <Box sx={{ flex: 1 }} />
          <Chip size="small" label="Données fictives de démonstration" sx={{ bgcolor: 'rgba(255,211,107,.9)', fontWeight: 600 }} />
          {storage && <Chip size="small" variant="outlined" sx={{ color: '#fff', borderColor: 'rgba(255,255,255,.4)' }} label={`Stockage : ${storage === 'prisma' ? 'PostgreSQL' : 'mémoire'}`} />}
        </Toolbar>
      </AppBar>
      <Drawer variant="permanent" sx={{ width: DRAWER, [`& .MuiDrawer-paper`]: { width: DRAWER, boxSizing: 'border-box', borderRight: '1px solid #e6e1f5' } }}>
        <Toolbar />
        <List sx={{ px: 1 }}>
          {nav.map((n) => (
            <ListItemButton
              key={n.id}
              selected={page === n.id || (n.id === 'content' && (page === 'dialogue' || page === 'minigame')) || (n.id === 'world' && (page === 'npc' || page === 'quest'))}
              onClick={() => go(n.id)}
              sx={{ borderRadius: 2, mb: 0.5 }}
            >
              <ListItemIcon sx={{ minWidth: 40 }}>{n.icon}</ListItemIcon>
              <ListItemText primary={n.label} />
            </ListItemButton>
          ))}
          <ListItemButton component="a" href={GAME_URL} target="_blank" sx={{ borderRadius: 2 }}>
            <ListItemIcon sx={{ minWidth: 40 }}><PlayIcon /></ListItemIcon>
            <ListItemText primary="Ouvrir le jeu" secondary="Tester comme un élève" />
          </ListItemButton>
        </List>
      </Drawer>
      <Box component="main" sx={{ flex: 1, p: 3, pt: 11, minWidth: 0 }}>
        {offline && <Alert severity="error" sx={{ mb: 2 }}>Le serveur ELEMENTA est injoignable. Lancez <code>pnpm dev:server</code>.</Alert>}
        {page === 'dashboard' && <Dashboard />}
        {page === 'live' && <LiveClass />}
        {page === 'content' && <ContentLibrary onOpen={(kind, id) => go(`${kind}/${id}`)} />}
        {page === 'dialogue' && route[1] && <DialogueEditor dialogueId={route[1]} onBack={() => go('content')} />}
        {page === 'minigame' && route[1] && <MinigameEditor minigameId={route[1]} onBack={() => go('content')} />}
        {page === 'world' && <WorldPage onOpen={go} />}
        {page === 'npc' && route[1] && <NpcEditor key={route[1]} npcId={route[1]} onBack={() => go('world')} onOpen={go} />}
        {page === 'map' && <MapEditor key={`${route[1]}/${route[2]}`} mapId={route[1]} variant={route[2]} onRoute={go} onOpen={go} />}
        {page === 'quest' && route[1] && <QuestEditor key={route[1]} questId={route[1]} onBack={() => go('world')} onOpen={go} />}
      </Box>
    </Box>
  );
}
