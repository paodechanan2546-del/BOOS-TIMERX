import { useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { Check, Copy, LogIn, LogOut, Plus, Volume2, VolumeX } from 'lucide-react';
import bossBackdropImg from './assets/images/boss_warzth_backdrop_1796855459670.jpg';
import { AddServerModal, MAX_SERVERS } from './components/AddServerModal';
import { CustomTimeModal } from './components/CustomTimeModal';
import { KillHistoryTable } from './components/KillHistoryTable';
import { QueuePanel } from './components/QueuePanel';
import { getServerStatus, ServerBoard, sortServersByCountdown } from './components/ServerBoard';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from './firebase';
import {
  KillLogEntry,
  QueueMember,
  SERVER_CITIES,
  ServerCity,
  ServerFilter,
  ServerTier,
  ServerTimer,
} from './types/server';
import { playCompletionChime } from './utils/soundAlert';
import {
  formatCountdownHMS,
  formatThailandDate,
  formatThailandTime,
} from './utils/thailandTime';

const STORAGE_SOUND_KEY = 'th-server-kill-timer-sound-v1';
const DEFAULT_BOARD_ID = 'boos-loop-main';

function sanitizeBoardId(raw: string | null): string {
  if (!raw) return DEFAULT_BOARD_ID;
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  return cleaned || DEFAULT_BOARD_ID;
}

function getInitialBoardId(): string {
  try {
    const params = new URLSearchParams(window.location.search);
    return sanitizeBoardId(params.get('room'));
  } catch {
    return DEFAULT_BOARD_ID;
  }
}

function getActorDisplayName(user: User): string {
  const raw = user.displayName?.trim() || user.email?.split('@')[0] || 'Player';
  return raw.slice(0, 60);
}

function makeDocId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState('');

  const [boardId, setBoardId] = useState<string>(getInitialBoardId);
  const [roomInput, setRoomInput] = useState<string>(getInitialBoardId);
  const [boardReady, setBoardReady] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const [servers, setServers] = useState<ServerTimer[]>([]);
  const [queue, setQueue] = useState<QueueMember[]>([]);
  const [logs, setLogs] = useState<KillLogEntry[]>([]);

  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_SOUND_KEY);
      return saved !== 'false';
    } catch {
      return true;
    }
  });

  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<ServerFilter>('all');
  const [tierFilter, setTierFilter] = useState<'all' | ServerTier>('all');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [customTimeServerId, setCustomTimeServerId] = useState<string | null>(null);

  const notifiedTargetsRef = useRef<Set<string>>(new Set());

  // Live 250ms ticker for crisp countdowns and Thailand clock
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 250);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_SOUND_KEY, String(soundEnabled));
    } catch {
      // Ignore
    }
  }, [soundEnabled]);

  // Auth readiness gate
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
      if (!currentUser) {
        setBoardReady(false);
      }
    });
    return unsub;
  }, []);

  // Ensure board & membership exist before attaching live listeners
  useEffect(() => {
    if (!authReady || !user) return;
    let cancelled = false;
    setBoardReady(false);

    async function ensureBoardAndMembership() {
      const currentUser = user!;
      const boardPath = `boards/${boardId}`;
      const boardRef = doc(db, 'boards', boardId);

      try {
        let boardExists = false;
        try {
          const snap = await getDoc(boardRef);
          boardExists = snap.exists();
        } catch {
          boardExists = false;
        }

        if (!boardExists) {
          await setDoc(boardRef, {
            title: 'BOOS LOOP',
            ownerId: currentUser.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        const memberRef = doc(db, 'boards', boardId, 'members', currentUser.uid);
        let memberExists = false;
        try {
          const memberSnap = await getDoc(memberRef);
          memberExists = memberSnap.exists();
        } catch {
          memberExists = false;
        }

        if (!memberExists) {
          await setDoc(memberRef, {
            uid: currentUser.uid,
            displayName: getActorDisplayName(currentUser),
            role: boardExists ? 'editor' : 'owner',
            joinedAt: serverTimestamp(),
          });
        }

        if (!cancelled) {
          setBoardReady(true);
        }
      } catch (error) {
        if (!cancelled) {
          handleFirestoreError(error, OperationType.WRITE, boardPath);
        }
      }
    }

    ensureBoardAndMembership();

    return () => {
      cancelled = true;
    };
  }, [authReady, user, boardId]);

  // Real-time Firestore sync listeners (servers, queue, logs) — visible to everyone immediately
  useEffect(() => {
    const serversPath = `boards/${boardId}/servers`;
    const serversQuery = query(collection(db, serversPath), limit(MAX_SERVERS));
    const unsubServers = onSnapshot(
      serversQuery,
      (snapshot) => {
        const items: ServerTimer[] = snapshot.docs.map((d) => {
          const data = d.data();
          const rawCity = typeof data.city === 'string' ? data.city : '';
          const city: ServerCity = (SERVER_CITIES as readonly string[]).includes(rawCity)
            ? (rawCity as ServerCity)
            : '';
          return {
            id: d.id,
            name: String(data.name ?? ''),
            tier: data.tier === 'off' ? 'off' : 'premium',
            serverNumber: typeof data.serverNumber === 'number' ? data.serverNumber : null,
            city,
            durationSeconds:
              typeof data.durationSeconds === 'number' ? data.durationSeconds : 3600,
            killTimestampMs:
              typeof data.killTimestampMs === 'number' ? data.killTimestampMs : null,
            targetTimestampMs:
              typeof data.targetTimestampMs === 'number' ? data.targetTimestampMs : null,
            note: String(data.note ?? ''),
          };
        });
        setServers(items);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, serversPath);
      }
    );

    const queuePath = `boards/${boardId}/queue`;
    const queueQuery = query(collection(db, queuePath), orderBy('position', 'asc'), limit(100));
    const unsubQueue = onSnapshot(
      queueQuery,
      (snapshot) => {
        const items: QueueMember[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            name: String(data.name ?? ''),
            position: typeof data.position === 'number' ? data.position : 0,
            addedAtMs: 0,
          };
        });
        setQueue(items);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, queuePath);
      }
    );

    const logsPath = `boards/${boardId}/logs`;
    const logsQuery = query(collection(db, logsPath), orderBy('createdAt', 'desc'), limit(50));
    const unsubLogs = onSnapshot(
      logsQuery,
      (snapshot) => {
        const items: KillLogEntry[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            serverId: String(data.serverId ?? ''),
            serverName: String(data.serverName ?? ''),
            killTimestampMs:
              typeof data.killTimestampMs === 'number' ? data.killTimestampMs : 0,
            targetTimestampMs:
              typeof data.targetTimestampMs === 'number' ? data.targetTimestampMs : 0,
            durationSeconds:
              typeof data.durationSeconds === 'number' ? data.durationSeconds : 3600,
            source: data.source === 'manual' ? 'manual' : 'kill',
          };
        });
        setLogs(items);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, logsPath);
      }
    );

    return () => {
      unsubServers();
      unsubQueue();
      unsubLogs();
    };
  }, [boardId]);

  // Trigger completion chime when any server crosses 0
  useEffect(() => {
    for (const srv of servers) {
      if (srv.targetTimestampMs === null) continue;
      const key = `${srv.id}:${srv.targetTimestampMs}`;
      const diffMs = srv.targetTimestampMs - nowMs;
      if (diffMs <= 0 && diffMs > -5000 && !notifiedTargetsRef.current.has(key)) {
        notifiedTargetsRef.current.add(key);
        if (soundEnabled) {
          playCompletionChime();
        }
      }
    }
  }, [nowMs, servers, soundEnabled]);

  // Update browser tab title with the soonest active countdown
  useEffect(() => {
    const sorted = sortServersByCountdown(servers, nowMs);
    const top = sorted[0];
    if (!top) {
      document.title = 'BOOS LOOP — นับเวลาถอยหลังเวลาประเทศไทย';
      return;
    }
    const status = getServerStatus(top, nowMs);
    if (status === 'counting' || status === 'warning' || status === 'imminent') {
      const rem = Math.max(0, Math.ceil((top.targetTimestampMs! - nowMs) / 1000));
      document.title = `${formatCountdownHMS(rem)} · ${top.name} — BOOS LOOP`;
    } else if (status === 'ready') {
      document.title = `บอสเกิดแล้ว · ${top.name} — BOOS LOOP`;
    } else {
      document.title = 'BOOS LOOP — นับเวลาถอยหลังเวลาประเทศไทย';
    }
  }, [servers, nowMs]);

  const handleSignIn = async () => {
    setAuthError('');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      setAuthError(
        error instanceof Error ? error.message : 'ไม่สามารถเข้าสู่ระบบด้วย Google ได้'
      );
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const handleCopyShareLink = async () => {
    const url = new URL(window.location.href);
    if (url.hostname.startsWith('ais-dev-')) {
      url.hostname = url.hostname.replace(/^ais-dev-/, 'ais-pre-');
    }
    url.searchParams.set('room', boardId);
    try {
      await navigator.clipboard.writeText(url.toString());
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      // Clipboard blocked
    }
  };

  const handleSwitchRoom = (nextRaw: string) => {
    const nextId = sanitizeBoardId(nextRaw);
    setRoomInput(nextId);
    if (nextId !== boardId) {
      setBoardId(nextId);
      const url = new URL(window.location.href);
      url.searchParams.set('room', nextId);
      window.history.replaceState({}, '', url.toString());
    }
  };

  const ensureCanEdit = (): boolean => {
    if (!user) {
      void handleSignIn();
      return false;
    }
    return boardReady;
  };

  const handleKillByServerId = async (serverId: string) => {
    if (!ensureCanEdit() || !user) return;
    const targetSrv = servers.find((s) => s.id === serverId);
    if (!targetSrv) return;

    const killMs = Date.now();
    const targetMs = killMs + targetSrv.durationSeconds * 1000;
    const batch = writeBatch(db);

    const serverRef = doc(db, 'boards', boardId, 'servers', serverId);
    batch.update(serverRef, {
      killTimestampMs: killMs,
      targetTimestampMs: targetMs,
      updatedBy: user.uid,
      updatedAt: serverTimestamp(),
    });

    const logId = makeDocId('log');
    const logRef = doc(db, 'boards', boardId, 'logs', logId);
    batch.set(logRef, {
      serverId: targetSrv.id,
      serverName: targetSrv.name.slice(0, 60),
      killTimestampMs: killMs,
      targetTimestampMs: targetMs,
      durationSeconds: Math.max(1, Math.min(864000, Math.round(targetSrv.durationSeconds))),
      source: 'kill',
      actorName: getActorDisplayName(user),
      actorUid: user.uid,
      createdAt: serverTimestamp(),
    });

    // Auto-shift queue on Kill
    if (queue.length > 1) {
      const firstMember = queue[0];
      const maxPos = queue[queue.length - 1].position;
      const queueRef = doc(db, 'boards', boardId, 'queue', firstMember.id);
      batch.update(queueRef, {
        position: maxPos + 100,
        updatedAt: serverTimestamp(),
      });
    }

    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `boards/${boardId}/servers/${serverId}`);
    }
  };

  const handleResetServer = async (serverId: string) => {
    if (!ensureCanEdit() || !user) return;
    const path = `boards/${boardId}/servers/${serverId}`;
    try {
      await updateDoc(doc(db, 'boards', boardId, 'servers', serverId), {
        killTimestampMs: null,
        targetTimestampMs: null,
        updatedBy: user.uid,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  const handleSetCustomDuration = async (serverId: string, durationSeconds: number) => {
    if (!user || !boardReady) return;
    const srv = servers.find((s) => s.id === serverId);
    if (!srv) return;
    const clampedDuration = Math.max(1, Math.min(864000, Math.round(durationSeconds)));
    const nextTarget =
      srv.killTimestampMs !== null ? srv.killTimestampMs + clampedDuration * 1000 : null;
    const path = `boards/${boardId}/servers/${serverId}`;

    try {
      await updateDoc(doc(db, 'boards', boardId, 'servers', serverId), {
        durationSeconds: clampedDuration,
        targetTimestampMs: nextTarget,
        updatedBy: user.uid,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  const handleSetKillTimeThailand = async (serverId: string, killTimestampMs: number) => {
    if (!user || !boardReady) return;
    const srv = servers.find((s) => s.id === serverId);
    if (!srv) return;
    const targetTimestampMs = killTimestampMs + srv.durationSeconds * 1000;

    const batch = writeBatch(db);
    batch.update(doc(db, 'boards', boardId, 'servers', serverId), {
      killTimestampMs: Math.max(0, Math.round(killTimestampMs)),
      targetTimestampMs: Math.max(0, Math.round(targetTimestampMs)),
      updatedBy: user.uid,
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'boards', boardId, 'logs', makeDocId('log')), {
      serverId: srv.id,
      serverName: srv.name.slice(0, 60),
      killTimestampMs: Math.max(0, Math.round(killTimestampMs)),
      targetTimestampMs: Math.max(0, Math.round(targetTimestampMs)),
      durationSeconds: Math.max(1, Math.min(864000, Math.round(srv.durationSeconds))),
      source: 'manual',
      actorName: getActorDisplayName(user),
      actorUid: user.uid,
      createdAt: serverTimestamp(),
    });

    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `boards/${boardId}/servers/${serverId}`);
    }
  };

  const handleSetTargetTimeThailand = async (serverId: string, targetTimestampMs: number) => {
    if (!user || !boardReady) return;
    const srv = servers.find((s) => s.id === serverId);
    if (!srv) return;
    const killTimestampMs =
      srv.killTimestampMs !== null && srv.killTimestampMs < targetTimestampMs
        ? srv.killTimestampMs
        : nowMs;
    const durationSeconds = Math.max(
      1,
      Math.min(864000, Math.round((targetTimestampMs - killTimestampMs) / 1000))
    );

    const batch = writeBatch(db);
    batch.update(doc(db, 'boards', boardId, 'servers', serverId), {
      killTimestampMs: Math.max(0, Math.round(killTimestampMs)),
      targetTimestampMs: Math.max(0, Math.round(targetTimestampMs)),
      durationSeconds,
      updatedBy: user.uid,
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'boards', boardId, 'logs', makeDocId('log')), {
      serverId: srv.id,
      serverName: srv.name.slice(0, 60),
      killTimestampMs: Math.max(0, Math.round(killTimestampMs)),
      targetTimestampMs: Math.max(0, Math.round(targetTimestampMs)),
      durationSeconds,
      source: 'manual',
      actorName: getActorDisplayName(user),
      actorUid: user.uid,
      createdAt: serverTimestamp(),
    });

    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `boards/${boardId}/servers/${serverId}`);
    }
  };

  const handleAddServers = async (
    items: {
      name: string;
      tier: ServerTier;
      serverNumber: number | null;
      city: ServerCity;
      note: string;
      durationSeconds: number;
    }[]
  ) => {
    if (!user || !boardReady) return;
    const available = Math.max(0, MAX_SERVERS - servers.length);
    if (available <= 0) return;

    const killMs = Date.now();
    const toCreate = items.slice(0, available);
    if (toCreate.length === 0) return;

    const batch = writeBatch(db);
    toCreate.forEach((item, idx) => {
      const serverId = makeDocId(`srv-${idx}`);
      const durationSec = Math.max(1, Math.min(864000, Math.round(item.durationSeconds)));
      const targetMs = killMs + durationSec * 1000;
      const safeName = item.name.trim().slice(0, 60) || 'Server';
      const safeNote = item.note.trim().slice(0, 100);
      const safeCity: ServerCity = (SERVER_CITIES as readonly string[]).includes(item.city)
        ? item.city
        : '';

      batch.set(doc(db, 'boards', boardId, 'servers', serverId), {
        name: safeName,
        tier: item.tier,
        serverNumber: item.serverNumber,
        city: safeCity,
        durationSeconds: durationSec,
        killTimestampMs: killMs,
        targetTimestampMs: targetMs,
        note: safeNote,
        updatedBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batch.set(doc(db, 'boards', boardId, 'logs', makeDocId(`log-${idx}`)), {
        serverId,
        serverName: safeName,
        killTimestampMs: killMs,
        targetTimestampMs: targetMs,
        durationSeconds: durationSec,
        source: 'kill',
        actorName: getActorDisplayName(user),
        actorUid: user.uid,
        createdAt: serverTimestamp(),
      });
    });

    try {
      await batch.commit();
      setFilter('all');
      setTierFilter('all');
      setSearchQuery('');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `boards/${boardId}/servers`);
    }
  };

  const handleRenameServer = async (serverId: string, name: string, note: string) => {
    if (!ensureCanEdit() || !user) return;
    const safeName = name.trim().slice(0, 60);
    if (!safeName) return;
    const safeNote = note.trim().slice(0, 100);
    const path = `boards/${boardId}/servers/${serverId}`;

    try {
      await updateDoc(doc(db, 'boards', boardId, 'servers', serverId), {
        name: safeName,
        note: safeNote,
        updatedBy: user.uid,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  const handleChangeServerCity = async (serverId: string, city: ServerCity) => {
    if (!ensureCanEdit() || !user) return;
    const safeCity: ServerCity = (SERVER_CITIES as readonly string[]).includes(city) ? city : '';
    const path = `boards/${boardId}/servers/${serverId}`;

    try {
      await updateDoc(doc(db, 'boards', boardId, 'servers', serverId), {
        city: safeCity,
        updatedBy: user.uid,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  const handleUpdateServerNote = async (serverId: string, note: string) => {
    if (!ensureCanEdit() || !user) return;
    const srv = servers.find((s) => s.id === serverId);
    const safeNote = note.trim().slice(0, 100);
    if (srv && srv.note === safeNote) return;
    const path = `boards/${boardId}/servers/${serverId}`;

    try {
      await updateDoc(doc(db, 'boards', boardId, 'servers', serverId), {
        note: safeNote,
        updatedBy: user.uid,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  const handleDeleteServer = async (serverId: string) => {
    if (!ensureCanEdit() || !user) return;
    const path = `boards/${boardId}/servers/${serverId}`;
    try {
      await deleteDoc(doc(db, 'boards', boardId, 'servers', serverId));
      if (customTimeServerId === serverId) {
        setCustomTimeServerId(null);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  };

  const handleClearLogs = async () => {
    if (!ensureCanEdit() || !user || logs.length === 0) return;
    const batch = writeBatch(db);
    logs.forEach((entry) => {
      batch.delete(doc(db, 'boards', boardId, 'logs', entry.id));
    });
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `boards/${boardId}/logs`);
    }
  };

  const handleAddQueueNames = async (names: string[]) => {
    if (!ensureCanEdit() || !user || names.length === 0) return;
    const currentMax = queue.reduce((acc, q) => Math.max(acc, q.position), 0);
    const batch = writeBatch(db);

    names.forEach((rawName, idx) => {
      const safeName = rawName.trim().slice(0, 60);
      if (!safeName) return;
      const qId = makeDocId(`q-${idx}`);
      batch.set(doc(db, 'boards', boardId, 'queue', qId), {
        name: safeName,
        position: currentMax + (idx + 1) * 100,
        addedBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `boards/${boardId}/queue`);
    }
  };

  const handleRotateQueueNext = async () => {
    if (!ensureCanEdit() || !user || queue.length <= 1) return;
    const first = queue[0];
    const maxPos = queue[queue.length - 1].position;
    const path = `boards/${boardId}/queue/${first.id}`;

    try {
      await updateDoc(doc(db, 'boards', boardId, 'queue', first.id), {
        position: maxPos + 100,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  const handleMoveQueueItem = async (index: number, direction: 'up' | 'down') => {
    if (!ensureCanEdit() || !user) return;
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= queue.length) return;

    const itemA = queue[index];
    const itemB = queue[targetIndex];
    const batch = writeBatch(db);
    batch.update(doc(db, 'boards', boardId, 'queue', itemA.id), {
      position: itemB.position,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'boards', boardId, 'queue', itemB.id), {
      position: itemA.position,
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `boards/${boardId}/queue`);
    }
  };

  const handleRemoveQueueItem = async (id: string) => {
    if (!ensureCanEdit() || !user) return;
    const path = `boards/${boardId}/queue/${id}`;
    try {
      await deleteDoc(doc(db, 'boards', boardId, 'queue', id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  };

  const handleClearQueue = async () => {
    if (!ensureCanEdit() || !user || queue.length === 0) return;
    const batch = writeBatch(db);
    queue.forEach((item) => {
      batch.delete(doc(db, 'boards', boardId, 'queue', item.id));
    });
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `boards/${boardId}/queue`);
    }
  };

  const isFull = servers.length >= MAX_SERVERS;
  const customTimeServer = servers.find((s) => s.id === customTimeServerId) ?? null;

  return (
    <div className="relative min-h-screen bg-zinc-950 text-zinc-100 flex flex-col overflow-x-hidden">
      {/* Boss WarZTH Atmospheric Background Layer */}
      <div
        aria-hidden="true"
        className="fixed inset-0 z-0 pointer-events-none overflow-hidden bg-gradient-to-b from-zinc-900 via-zinc-950 to-zinc-950"
      >
        <img
          src={bossBackdropImg}
          alt="Boss WarZTH"
          referrerPolicy="no-referrer"
          onError={(e) => {
            e.currentTarget.style.display = 'none';
          }}
          className="w-full h-full object-cover object-center opacity-45"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-zinc-950/60 via-zinc-950/75 to-zinc-950/90" />
      </div>

      {/* Top Bar: 3-zone contract */}
      <header className="relative z-10 h-14 sm:h-16 bg-zinc-900/90 backdrop-blur-md border-b border-zinc-800 px-4 sm:px-6 flex items-center justify-between gap-4 sm:gap-8 shrink-0">
        <a
          href="#server-board"
          className="font-display text-lg font-bold tracking-tight text-zinc-100 whitespace-nowrap shrink-0"
        >
          BOOS LOOP
        </a>

        <nav
          aria-label="เมนูหลัก"
          className="hidden md:flex items-center gap-6 text-sm font-medium text-zinc-400"
        >
          <a
            href="#queue-panel"
            className="hover:text-zinc-100 transition-colors whitespace-nowrap shrink-0"
          >
            ลำดับคิว
          </a>
          <a
            href="#server-board"
            className="hover:text-zinc-100 transition-colors whitespace-nowrap shrink-0"
          >
            ตารางเวลา
          </a>
          <a
            href="#kill-history"
            className="hover:text-zinc-100 transition-colors whitespace-nowrap shrink-0"
          >
            ประวัติการ Kill
          </a>
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          {user ? (
            <button
              type="button"
              disabled={isFull || !boardReady}
              onClick={() => setIsAddModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-zinc-950 bg-zinc-100 rounded-lg hover:bg-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isFull ? 'ครบ 50 เซิฟแล้ว' : 'เพิ่ม Server'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSignIn}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-zinc-950 bg-zinc-100 rounded-lg hover:bg-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
              <span>เข้าสู่ระบบ Google</span>
            </button>
          )}
        </div>
      </header>

      {/* Centered Workspace */}
      <main className="relative z-10 flex-1 w-full px-3 sm:px-6 py-4 sm:py-8">
        <div className="max-w-6xl mx-auto space-y-4 sm:space-y-6">
          {/* Thailand Time Reference Bar */}
          <div className="bg-zinc-900/90 backdrop-blur-sm border border-zinc-800 rounded-xl px-4 sm:px-6 py-3 sm:py-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
              <span className="text-xs font-medium text-zinc-400">
                เวลาไทย (UTC+7)
              </span>
              <span className="font-mono tabular-nums text-xl sm:text-2xl font-bold text-zinc-100">
                {formatThailandTime(nowMs)}
              </span>
              <span className="text-xs text-zinc-400 hidden sm:inline">{formatThailandDate(nowMs)}</span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setSoundEnabled((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-medium text-zinc-200 bg-zinc-950 border border-zinc-800 rounded-lg hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {soundEnabled ? (
                  <>
                    <Volume2 className="w-3.5 h-3.5 text-zinc-200" aria-hidden="true" />
                    <span>เสียง: เปิด</span>
                  </>
                ) : (
                  <>
                    <VolumeX className="w-3.5 h-3.5 text-zinc-500" aria-hidden="true" />
                    <span>เสียง: ปิด</span>
                  </>
                )}
              </button>

              {user && (
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-medium text-zinc-400 hover:text-zinc-100 bg-zinc-950 border border-zinc-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>ออก</span>
                </button>
              )}
            </div>
          </div>

          {/* Shared Room Sync & Auth Bar */}
          <div className="bg-zinc-900/90 backdrop-blur-sm border border-zinc-800 rounded-xl px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-xs">
              {user ? (
                <span className="text-zinc-400">
                  ผู้ใช้: <strong className="text-zinc-200">{getActorDisplayName(user)}</strong>
                </span>
              ) : (
                <span className="text-zinc-300">
                  กำลังดูเวลาแบบเรียลไทม์ (เข้าสู่ระบบ Google เพื่อกด Kill / แก้ไข)
                </span>
              )}
              <span className="text-zinc-600">·</span>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSwitchRoom(roomInput);
                }}
                className="inline-flex items-center gap-1.5"
              >
                <label htmlFor="room-code-input" className="text-zinc-400">
                  ห้อง:
                </label>
                <input
                  id="room-code-input"
                  type="text"
                  value={roomInput}
                  onChange={(e) => setRoomInput(e.target.value)}
                  className="w-28 sm:w-36 px-2.5 py-1 text-xs font-mono bg-zinc-950 border border-zinc-800 rounded-md text-zinc-100 focus:outline-none focus:ring-1 focus:ring-zinc-400"
                />
                {roomInput !== boardId && (
                  <button
                    type="submit"
                    className="px-2.5 py-1 text-xs font-medium text-zinc-950 bg-zinc-100 hover:bg-white rounded-md cursor-pointer"
                  >
                    เปลี่ยนห้อง
                  </button>
                )}
              </form>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!user && authReady && (
                <button
                  type="button"
                  onClick={handleSignIn}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-950 bg-zinc-100 hover:bg-white rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>เข้าสู่ระบบ Google</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleCopyShareLink}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-200 bg-zinc-950 border border-zinc-800 hover:bg-zinc-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copiedLink ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                    <span className="text-emerald-400">คัดลอกลิงก์ห้องแล้ว</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>คัดลอกลิงก์แชร์</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {authError && (
            <div className="bg-red-950/70 border border-red-800/70 rounded-xl px-4 py-2.5 text-xs text-red-200">
              {authError} — หากเปิดในแอปแชท (เช่น LINE) กรุณาเปิดลิงก์ผ่าน Chrome หรือ Safari
            </div>
          )}

          {/* Mobile Quick Jump Strip */}
          <div className="md:hidden grid grid-cols-3 gap-1 p-1 bg-zinc-900/90 backdrop-blur-sm border border-zinc-800 rounded-xl text-xs font-medium">
            <a
              href="#server-board"
              className="py-2 text-center rounded-lg bg-zinc-800 text-zinc-100 whitespace-nowrap"
            >
              ตาราง Server ({servers.length})
            </a>
            <a
              href="#queue-panel"
              className="py-2 text-center rounded-lg text-zinc-300 hover:bg-zinc-800/60 whitespace-nowrap"
            >
              ลำดับคิว ({queue.length})
            </a>
            <a
              href="#kill-history"
              className="py-2 text-center rounded-lg text-zinc-300 hover:bg-zinc-800/60 whitespace-nowrap"
            >
              ประวัติ Kill
            </a>
          </div>

          <div className="flex flex-col gap-5 sm:gap-6">
            {/* Queue Management Bar (Below ServerBoard on mobile, above on desktop) */}
            <div className="order-2 md:order-1">
              <QueuePanel
                queue={queue}
                onAddNames={handleAddQueueNames}
                onRotateNext={handleRotateQueueNext}
                onMoveItem={handleMoveQueueItem}
                onRemoveItem={handleRemoveQueueItem}
                onClearQueue={handleClearQueue}
              />
            </div>

            {/* Server Schedule Board (First on mobile!) */}
            <div className="order-1 md:order-2">
              <ServerBoard
                servers={servers}
                queue={queue}
                nowMs={nowMs}
                canEdit={Boolean(user && boardReady)}
                searchQuery={searchQuery}
                filter={filter}
                tierFilter={tierFilter}
                onSearchChange={setSearchQuery}
                onFilterChange={setFilter}
                onTierFilterChange={setTierFilter}
                onKillServer={handleKillByServerId}
                onResetServer={handleResetServer}
                onDeleteServer={handleDeleteServer}
                onRenameServer={handleRenameServer}
                onChangeCity={handleChangeServerCity}
                onUpdateNote={handleUpdateServerNote}
                onOpenCustomTime={(id) => {
                  if (!ensureCanEdit()) return;
                  setCustomTimeServerId(id);
                }}
                onOpenAddModal={() => {
                  if (!ensureCanEdit()) return;
                  setIsAddModalOpen(true);
                }}
              />
            </div>

            {/* Kill History Table */}
            <div className="order-3">
              <KillHistoryTable
                logs={logs}
                selectedServerId=""
                selectedServerName="ทุก Server"
                onClearLogs={handleClearLogs}
              />
            </div>
          </div>
        </div>
      </main>

      <AddServerModal
        isOpen={isAddModalOpen}
        existingServers={servers}
        onClose={() => setIsAddModalOpen(false)}
        onAddServers={handleAddServers}
      />

      <CustomTimeModal
        server={customTimeServer}
        nowMs={nowMs}
        onClose={() => setCustomTimeServerId(null)}
        onSetCustomDuration={handleSetCustomDuration}
        onSetKillTimeThailand={handleSetKillTimeThailand}
        onSetTargetTimeThailand={handleSetTargetTimeThailand}
      />
    </div>
  );
}
