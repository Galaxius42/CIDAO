import { useEffect, useMemo, useState } from 'react';
import {
  Alert, Avatar, Box, Card, CardContent, Chip, LinearProgress, MenuItem, Select, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TableSortLabel, TextField, Tooltip,
} from '@mui/material';
import { Stack, Typography } from '../components/layout';
import { api, PACK_ID, type ClassSummary, type StudentRow } from '../api';
import type { Quest } from '@elementa/core';

type SortKey = 'name' | 'xp' | 'progress' | 'accuracy' | 'lastSeen';

const STATUS = {
  inactive: { label: 'Non commencée', color: 'default' },
  active: { label: 'En cours', color: 'warning' },
  completed: { label: 'Terminée', color: 'success' },
} as const;

function Kpi({ label, value, sub, color = '#6d4bc8' }: { label: string; value: string; sub?: string; color?: string }) {
  return (
    <Card sx={{ flex: '1 1 180px' }}>
      <CardContent>
        <Typography variant="body2" color="text.secondary">{label}</Typography>
        <Typography variant="h4" sx={{ color, my: 0.5 }}>{value}</Typography>
        {sub && <Typography variant="caption" color="text.secondary">{sub}</Typography>}
      </CardContent>
    </Card>
  );
}

function relative(iso: string | null) {
  if (!iso) return 'jamais';
  const days = Math.floor((Date.UTC(2026, 11, 12, 9) - Date.parse(iso)) / 86400_000);
  return days <= 0 ? "aujourd'hui" : days === 1 ? 'hier' : `il y a ${days} j`;
}

export function Dashboard() {
  const [classes, setClasses] = useState<ClassSummary[]>([]);
  const [classId, setClassId] = useState('4e-b');
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [quest, setQuest] = useState<Quest | null>(null);
  const [sort, setSort] = useState<{ key: SortKey; dir: 'asc' | 'desc' }>({ key: 'progress', dir: 'desc' });
  const [filter, setFilter] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.classes().then(setClasses).catch((e) => setError(String(e.message)));
    api.pack(PACK_ID).then((p) => setQuest(p.quests[p.manifest.mainQuest] ?? null)).catch(() => undefined);
  }, []);
  useEffect(() => {
    api.classDetail(classId).then((d) => setStudents(d.students)).catch((e) => setError(String(e.message)));
  }, [classId]);

  const current = classes.find((c) => c.id === classId);
  const objectives = quest?.objectives ?? [];

  const funnel = useMemo(
    () => objectives.map((o, i) => ({ label: o.description, count: students.filter((s) => s.objectivesDone > i).length })),
    [objectives, students],
  );
  const difficulties = useMemo(() => {
    const m = new Map<string, number>();
    students.forEach((s) => s.difficulties.forEach((d) => m.set(d, (m.get(d) ?? 0) + 1)));
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [students]);

  const rows = useMemo(() => {
    const val = (s: StudentRow): number | string => {
      switch (sort.key) {
        case 'name': return s.firstName;
        case 'xp': return s.xp;
        case 'progress': return s.objectivesDone * 1000 + s.xp;
        case 'accuracy': return s.accuracy ?? -1;
        case 'lastSeen': return s.lastSeenAt ?? '';
      }
    };
    return students
      .filter((s) => `${s.firstName} ${s.lastInitial}`.toLowerCase().includes(filter.toLowerCase()))
      .sort((a, b) => {
        const x = val(a);
        const y = val(b);
        const c = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y));
        return sort.dir === 'asc' ? c : -c;
      });
  }, [students, sort, filter]);

  const head = (key: SortKey, label: string) => (
    <TableSortLabel active={sort.key === key} direction={sort.key === key ? sort.dir : 'desc'} onClick={() => setSort({ key, dir: sort.key === key && sort.dir === 'desc' ? 'asc' : 'desc' })}>
      {label}
    </TableSortLabel>
  );

  return (
    <Stack spacing={3}>
      <Stack direction="row" alignItems="center" spacing={2}>
        <Box sx={{ flex: 1 }}>
          <Typography variant="h4">Tableau de bord</Typography>
          <Typography color="text.secondary">{current ? `${current.school} · ${current.studentCount} élèves` : 'Chargement…'}</Typography>
        </Box>
        <Select size="small" value={classes.some((c) => c.id === classId) ? classId : ''} onChange={(e) => setClassId(e.target.value)} data-testid="class-select" sx={{ minWidth: 160, bgcolor: 'white' }}>
          {classes.map((c) => <MenuItem key={c.id} value={c.id}>{c.name}</MenuItem>)}
        </Select>
      </Stack>

      {error && <Alert severity="error">{error}</Alert>}

      {current && (
        <Stack direction="row" flexWrap="wrap" gap={2} data-testid="kpis">
          <Kpi label="Quête « L'Éveil de l'Atome » terminée" value={`${Math.round(current.completionRate * 100)} %`} sub={`${students.filter((s) => s.questStatus === 'completed').length} élèves sur ${current.studentCount}`} color="#16a34a" />
          <Kpi label="Actifs ces 7 derniers jours" value={`${current.activeLast7Days}`} sub={`sur ${current.studentCount} élèves`} color="#0ea5b7" />
          <Kpi label="XP moyenne" value={`${current.averageXp}`} sub="points d'expérience" />
          <Kpi label="Réussite au banc atomique" value={`${Math.round(current.accuracy * 100)} %`} sub={`${current.atomsBuilt} atomes validés`} color="#d97706" />
        </Stack>
      )}

      <Stack direction={{ xs: 'column', lg: 'row' }} gap={2}>
        <Card sx={{ flex: 2 }}>
          <CardContent>
            <Typography variant="h6" gutterBottom>Progression dans la quête principale</Typography>
            <Stack spacing={1.5}>
              {funnel.map((f, i) => (
                <Box key={f.label}>
                  <Stack direction="row" justifyContent="space-between">
                    <Typography variant="body2">{i + 1}. {f.label}</Typography>
                    <Typography variant="body2" fontWeight={650}>{f.count} / {students.length}</Typography>
                  </Stack>
                  <LinearProgress variant="determinate" value={students.length ? (f.count / students.length) * 100 : 0} sx={{ height: 10, borderRadius: 5, mt: 0.5 }} />
                </Box>
              ))}
            </Stack>
          </CardContent>
        </Card>
        <Card sx={{ flex: 1 }}>
          <CardContent>
            <Typography variant="h6" gutterBottom>Notions à retravailler</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>Déduites des erreurs répétées au banc atomique.</Typography>
            {difficulties.length === 0 && <Typography variant="body2">Aucune difficulté récurrente détectée.</Typography>}
            <Stack spacing={1}>
              {difficulties.map(([d, n]) => (
                <Stack key={d} direction="row" justifyContent="space-between" alignItems="center">
                  <Chip label={d} color="warning" variant="outlined" />
                  <Typography variant="body2">{n} élève{n > 1 ? 's' : ''}</Typography>
                </Stack>
              ))}
            </Stack>
          </CardContent>
        </Card>
      </Stack>

      <Card>
        <CardContent>
          <Stack direction="row" alignItems="center" sx={{ mb: 1 }}>
            <Typography variant="h6" sx={{ flex: 1 }}>Élèves</Typography>
            <TextField size="small" placeholder="Rechercher un élève" value={filter} onChange={(e) => setFilter(e.target.value)} />
          </Stack>
          <TableContainer>
            <Table size="small" data-testid="students-table">
              <TableHead>
                <TableRow>
                  <TableCell>{head('name', 'Élève')}</TableCell>
                  <TableCell>{head('progress', 'Quête')}</TableCell>
                  <TableCell align="right">{head('xp', 'XP / niveau')}</TableCell>
                  <TableCell align="right">Atomes</TableCell>
                  <TableCell align="right">{head('accuracy', 'Réussite')}</TableCell>
                  <TableCell>Difficultés</TableCell>
                  <TableCell align="right">{head('lastSeen', 'Dernière activité')}</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.map((s) => (
                  <TableRow key={s.id} hover>
                    <TableCell>
                      <Stack direction="row" spacing={1.5} alignItems="center">
                        <Avatar sx={{ width: 30, height: 30, fontSize: 14, bgcolor: `hsl(${(s.id.charCodeAt(7) * 47) % 360} 55% 55%)` }}>{s.firstName[0]}</Avatar>
                        <span>{s.firstName} {s.lastInitial}.</span>
                      </Stack>
                    </TableCell>
                    <TableCell>
                      <Stack direction="row" spacing={1} alignItems="center">
                        <Chip size="small" label={STATUS[s.questStatus].label} color={STATUS[s.questStatus].color} />
                        <Tooltip title={`${s.objectivesDone} objectif(s) sur ${objectives.length}`}>
                          <LinearProgress variant="determinate" value={objectives.length ? Math.min(100, (s.objectivesDone / objectives.length) * 100) : 0} sx={{ width: 70, height: 6, borderRadius: 3 }} />
                        </Tooltip>
                      </Stack>
                    </TableCell>
                    <TableCell align="right">{s.xp} · niv. {s.level}</TableCell>
                    <TableCell align="right">{s.atomsBuilt} / 3</TableCell>
                    <TableCell align="right">{s.accuracy === null ? '—' : `${Math.round(s.accuracy * 100)} %`}</TableCell>
                    <TableCell>{s.difficulties.map((d) => <Chip key={d} size="small" label={d} variant="outlined" color="warning" sx={{ mr: 0.5 }} />)}</TableCell>
                    <TableCell align="right">{relative(s.lastSeenAt)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </CardContent>
      </Card>
    </Stack>
  );
}
