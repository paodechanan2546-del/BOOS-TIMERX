import { useEffect, useState } from 'react';
import {
  Check,
  Clock,
  Crosshair,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Server,
  Trash2,
  X,
} from 'lucide-react';
import {
  QueueMember,
  SERVER_CITIES,
  ServerCity,
  ServerFilter,
  ServerStatus,
  ServerTier,
  ServerTimer,
} from '../types/server';
import { formatCountdownHMS, formatDurationTH, formatThailandTime } from '../utils/thailandTime';
import { MAX_SERVERS } from './AddServerModal';

interface ServerBoardProps {
  servers: ServerTimer[];
  queue: QueueMember[];
  nowMs: number;
  canEdit?: boolean;
  searchQuery: string;
  filter: ServerFilter;
  tierFilter: 'all' | ServerTier;
  onSearchChange: (q: string) => void;
  onFilterChange: (f: ServerFilter) => void;
  onTierFilterChange: (t: 'all' | ServerTier) => void;
  onKillServer: (id: string) => void;
  onResetServer: (id: string) => void;
  onDeleteServer: (id: string) => void;
  onRenameServer: (id: string, name: string, note: string) => void;
  onChangeCity: (id: string, city: ServerCity) => void;
  onUpdateNote: (id: string, note: string) => void;
  onOpenCustomTime: (id: string) => void;
  onOpenAddModal: () => void;
}

const PREMIUM_TEXT_CLASS =
  'font-bold text-amber-300 [text-shadow:0_0_10px_rgba(251,191,36,0.8)]';
const OFF_TEXT_CLASS = 'font-bold text-white';

function NoteInput({
  initialNote,
  serverName,
  disabled,
  onSave,
}: {
  initialNote: string;
  serverName: string;
  disabled?: boolean;
  onSave: (note: string) => void;
}) {
  const [draft, setDraft] = useState(initialNote);
  const [isFocused, setIsFocused] = useState(false);

  useEffect(() => {
    if (!isFocused) {
      setDraft(initialNote);
    }
  }, [initialNote, isFocused]);

  const commit = () => {
    if (disabled) return;
    const trimmed = draft.trim().slice(0, 100);
    setDraft(trimmed);
    if (trimmed !== initialNote) {
      onSave(trimmed);
    }
  };

  const isDirty = !disabled && draft.trim().slice(0, 100) !== initialNote;

  return (
    <div className="relative flex items-center gap-1">
      <input
        type="text"
        maxLength={100}
        disabled={disabled}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onFocus={() => setIsFocused(true)}
        onBlur={() => {
          setIsFocused(false);
          commit();
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.currentTarget.blur();
          }
        }}
        placeholder={disabled ? 'เข้าสู่ระบบเพื่อจดหมายเหตุ' : 'หมายเหตุเจอคน...'}
        aria-label={`หมายเหตุ ${serverName}`}
        className="w-full min-w-[140px] px-2.5 py-1.5 text-xs bg-zinc-950 border border-zinc-800 rounded-lg text-zinc-100 placeholder:text-zinc-500 disabled:opacity-65 focus:outline-none focus:ring-2 focus:ring-zinc-400 focus:border-transparent"
      />
      {isDirty && (
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            commit();
          }}
          aria-label={`บันทึกหมายเหตุ ${serverName}`}
          className="p-1.5 text-emerald-400 hover:bg-zinc-800 rounded-md shrink-0 cursor-pointer"
        >
          <Check className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

export function getServerStatus(server: ServerTimer, nowMs: number): ServerStatus {
  if (server.targetTimestampMs === null) return 'idle';
  const remainingSec = Math.ceil((server.targetTimestampMs - nowMs) / 1000);
  if (remainingSec <= 0) return 'ready';
  if (remainingSec < 60) return 'imminent';
  if (remainingSec <= 300) return 'warning';
  return 'counting';
}

export function sortServersByCountdown(servers: ServerTimer[], nowMs: number): ServerTimer[] {
  return [...servers].sort((a, b) => {
    const statusA = getServerStatus(a, nowMs);
    const statusB = getServerStatus(b, nowMs);

    const rank = (st: ServerStatus) => {
      if (st === 'imminent' || st === 'warning' || st === 'counting') return 0;
      if (st === 'ready') return 1;
      return 2;
    };

    const rankA = rank(statusA);
    const rankB = rank(statusB);
    if (rankA !== rankB) return rankA - rankB;

    if (rankA === 0) {
      return (a.targetTimestampMs ?? 0) - (b.targetTimestampMs ?? 0);
    }
    if (rankA === 1) {
      return (b.targetTimestampMs ?? 0) - (a.targetTimestampMs ?? 0);
    }
    if (a.serverNumber !== null && b.serverNumber !== null) {
      return a.serverNumber - b.serverNumber;
    }
    if (a.serverNumber !== null) return -1;
    if (b.serverNumber !== null) return 1;
    return a.name.localeCompare(b.name, 'th');
  });
}

export function ServerBoard({
  servers,
  queue,
  nowMs,
  canEdit = true,
  searchQuery,
  filter,
  tierFilter,
  onSearchChange,
  onFilterChange,
  onTierFilterChange,
  onKillServer,
  onResetServer,
  onDeleteServer,
  onRenameServer,
  onChangeCity,
  onUpdateNote,
  onOpenCustomTime,
  onOpenAddModal,
}: ServerBoardProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editNote, setEditNote] = useState('');

  const sortedServers = sortServersByCountdown(servers, nowMs);

  const filteredServers = sortedServers.filter((srv, idx) => {
    const assignedQueue = queue.length > 0 ? queue[idx % queue.length] : null;
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      srv.name.toLowerCase().includes(q) ||
      srv.note.toLowerCase().includes(q) ||
      srv.city.toLowerCase().includes(q) ||
      (assignedQueue ? assignedQueue.name.toLowerCase().includes(q) : false);
    if (!matchesSearch) return false;

    if (tierFilter !== 'all' && srv.tier !== tierFilter) return false;

    const status = getServerStatus(srv, nowMs);
    if (filter === 'active') {
      return status === 'counting' || status === 'warning' || status === 'imminent';
    }
    if (filter === 'ready') return status === 'ready';
    return true;
  });

  const activeCount = servers.filter((s) => {
    const st = getServerStatus(s, nowMs);
    return st === 'counting' || st === 'warning' || st === 'imminent';
  }).length;

  const readyCount = servers.filter((s) => getServerStatus(s, nowMs) === 'ready').length;
  const premiumCount = servers.filter((s) => s.tier === 'premium').length;
  const offCount = servers.filter((s) => s.tier === 'off').length;

  const isFull = servers.length >= MAX_SERVERS;

  const startEdit = (srv: ServerTimer) => {
    setEditingId(srv.id);
    setEditName(srv.name);
    setEditNote(srv.note);
  };

  const saveEdit = (id: string) => {
    const trimmed = editName.trim();
    if (!trimmed) return;
    onRenameServer(id, trimmed, editNote.trim());
    setEditingId(null);
  };

  return (
    <section
      id="server-board"
      className="bg-zinc-900/90 backdrop-blur-sm border border-zinc-800 rounded-xl overflow-hidden"
    >
      <div className="p-4 sm:p-6 border-b border-zinc-800 space-y-3 sm:space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-base sm:text-lg font-semibold text-zinc-100 tabular-nums">
              ตารางเวลา Server ({servers.length}/{MAX_SERVERS})
            </h1>
            <p className="text-xs text-zinc-400 mt-0.5">
              กด Kill เพื่อนับถอยหลัง 1 ชั่วโมงตามเวลาไทย หรือกดกำหนดเวลาเองได้ตามต้องการ
            </p>
          </div>

          <button
            type="button"
            disabled={isFull}
            onClick={onOpenAddModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-zinc-950 bg-zinc-100 hover:bg-white disabled:opacity-40 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{isFull ? 'ครบ 50 เซิฟแล้ว' : 'เพิ่ม Server'}</span>
          </button>
        </div>

        {/* Search & Filters */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
          <div className="relative">
            <Search
              className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="ค้นหาชื่อหรือหมายเลข Server..."
              aria-label="ค้นหาชื่อ Server"
              className="w-full pl-9 pr-3 py-2 text-sm bg-zinc-950 border border-zinc-800 rounded-lg text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-zinc-400 focus:border-transparent"
            />
          </div>

          <div className="grid grid-cols-3 gap-1 p-1 bg-zinc-950 border border-zinc-800 rounded-lg">
            <button
              type="button"
              onClick={() => onTierFilterChange('all')}
              className={`px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tierFilter === 'all'
                  ? 'bg-zinc-800 text-zinc-100'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              ทุกแบบ ({servers.length})
            </button>
            <button
              type="button"
              onClick={() => onTierFilterChange('premium')}
              className={`px-2 py-1.5 text-xs rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${PREMIUM_TEXT_CLASS} ${
                tierFilter === 'premium'
                  ? 'bg-zinc-800'
                  : 'opacity-80 hover:opacity-100'
              }`}
            >
              Premium ({premiumCount})
            </button>
            <button
              type="button"
              onClick={() => onTierFilterChange('off')}
              className={`px-2 py-1.5 text-xs rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${OFF_TEXT_CLASS} ${
                tierFilter === 'off'
                  ? 'bg-zinc-800'
                  : 'opacity-80 hover:opacity-100'
              }`}
            >
              Off ({offCount})
            </button>
          </div>

          <div className="grid grid-cols-3 gap-1 p-1 bg-zinc-950 border border-zinc-800 rounded-lg">
            <button
              type="button"
              onClick={() => onFilterChange('all')}
              className={`px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filter === 'all'
                  ? 'bg-zinc-800 text-zinc-100'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              ทั้งหมด
            </button>
            <button
              type="button"
              onClick={() => onFilterChange('active')}
              className={`px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filter === 'active'
                  ? 'bg-zinc-800 text-zinc-100'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              กำลังนับ ({activeCount})
            </button>
            <button
              type="button"
              onClick={() => onFilterChange('ready')}
              className={`px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filter === 'ready'
                  ? 'bg-zinc-800 text-zinc-100'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              บอสเกิดแล้ว ({readyCount})
            </button>
          </div>
        </div>
      </div>

      {/* Simple Schedule Table */}
      {servers.length === 0 ? (
        <div className="p-12 text-center space-y-3">
          <Server className="w-8 h-8 text-zinc-600 mx-auto" aria-hidden="true" />
          <div className="space-y-1">
            <p className="text-sm font-medium text-zinc-200">ยังไม่มี Server ในตารางเวลา</p>
            <p className="text-xs text-zinc-400">
              กดปุ่มเพิ่ม Server เพื่อเลือกหมายเลขเซิฟ (1–50) พร้อมระบุเป็น Premium หรือ Off
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenAddModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-zinc-950 bg-zinc-100 rounded-lg hover:bg-white transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>เพิ่ม Server</span>
          </button>
        </div>
      ) : filteredServers.length === 0 ? (
        <div className="p-10 text-center space-y-2">
          <Server className="w-7 h-7 text-zinc-600 mx-auto" aria-hidden="true" />
          <p className="text-sm text-zinc-400">ไม่พบ Server ที่ตรงกับเงื่อนไข</p>
          <button
            type="button"
            onClick={() => {
              onSearchChange('');
              onFilterChange('all');
              onTierFilterChange('all');
            }}
            className="text-xs font-medium text-zinc-100 underline underline-offset-2 cursor-pointer"
          >
            แสดงทั้งหมด
          </button>
        </div>
      ) : (
        <>
          {/* Mobile Touch Card View */}
          <div className="md:hidden divide-y divide-zinc-800/80">
            {filteredServers.map((srv, index) => {
              const status = getServerStatus(srv, nowMs);
              const remainingSec =
                srv.targetTimestampMs !== null
                  ? Math.max(0, Math.ceil((srv.targetTimestampMs - nowMs) / 1000))
                  : srv.durationSeconds;
              const isEditing = editingId === srv.id;
              const queuePos = queue.length > 0 ? index % queue.length : -1;
              const assignedMember = queuePos >= 0 ? queue[queuePos] : null;
              const countdownColorClass =
                status === 'ready' || status === 'imminent'
                  ? 'text-emerald-400'
                  : status === 'warning'
                    ? 'text-yellow-400'
                    : status === 'counting'
                      ? 'text-red-400'
                      : 'text-zinc-500';

              return (
                <div key={srv.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      {isEditing ? (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <input
                            type="text"
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            aria-label="ชื่อ Server"
                            className="w-32 px-2 py-1.5 text-xs bg-zinc-950 border border-zinc-700 rounded text-zinc-100 focus:outline-none focus:ring-1 focus:ring-zinc-400"
                          />
                          <input
                            type="text"
                            value={editNote}
                            onChange={(e) => setEditNote(e.target.value)}
                            placeholder="หมายเหตุ"
                            aria-label="หมายเหตุ"
                            className="w-28 px-2 py-1.5 text-xs bg-zinc-950 border border-zinc-700 rounded text-zinc-100 focus:outline-none focus:ring-1 focus:ring-zinc-400"
                          />
                          <button
                            type="button"
                            onClick={() => saveEdit(srv.id)}
                            aria-label="บันทึก"
                            className="p-1.5 text-emerald-400 hover:bg-zinc-800 rounded cursor-pointer"
                          >
                            <Check className="w-4 h-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            aria-label="ยกเลิก"
                            className="p-1.5 text-zinc-400 hover:bg-zinc-800 rounded cursor-pointer"
                          >
                            <X className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono tabular-nums text-xs text-zinc-500">
                            {String(index + 1).padStart(2, '0')}
                          </span>
                          <span
                            className={`text-sm truncate ${
                              srv.tier === 'premium' ? PREMIUM_TEXT_CLASS : OFF_TEXT_CLASS
                            }`}
                          >
                            {srv.name}
                          </span>
                          <button
                            type="button"
                            onClick={() => startEdit(srv)}
                            aria-label={`แก้ไขชื่อ ${srv.name}`}
                            className="p-1 text-zinc-500 hover:text-zinc-200 rounded transition-colors cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-zinc-400">
                        {assignedMember && (
                          <>
                            <span
                              className={
                                index === 0
                                  ? 'text-emerald-400 font-semibold'
                                  : 'text-zinc-200 font-medium'
                              }
                            >
                              คิวที่ {queuePos + 1} · {assignedMember.name}
                            </span>
                            <span>·</span>
                          </>
                        )}
                        <span className={srv.tier === 'premium' ? PREMIUM_TEXT_CLASS : OFF_TEXT_CLASS}>
                          {srv.tier === 'premium' ? 'Premium' : 'Off'}
                        </span>
                        {srv.city && (
                          <>
                            <span>·</span>
                            <span className="text-zinc-100 font-medium">{srv.city}</span>
                          </>
                        )}
                        <span>·</span>
                        <span>{formatDurationTH(srv.durationSeconds)}</span>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className={`font-mono tabular-nums text-lg font-bold ${countdownColorClass}`}>
                        {status === 'ready' ? '00:00:00' : formatCountdownHMS(remainingSec)}
                      </div>
                      <div className={`text-[11px] font-medium ${countdownColorClass}`}>
                        {status === 'idle' && 'พร้อม Kill'}
                        {status === 'counting' && 'กำลังนับถอยหลัง'}
                        {status === 'warning' && 'ใกล้บอสเกิด'}
                        {status === 'imminent' && 'ต่ำกว่า 1 นาที'}
                        {status === 'ready' && 'บอสเกิดแล้ว'}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 px-3 py-2 bg-zinc-950/80 border border-zinc-800/80 rounded-lg text-xs">
                    <div>
                      <span className="text-zinc-500">เวลา Kill: </span>
                      <span className="font-mono tabular-nums text-zinc-300">
                        {srv.killTimestampMs !== null
                          ? `${formatThailandTime(srv.killTimestampMs)} น.`
                          : '--:--:--'}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="text-zinc-500">บอสเกิด: </span>
                      <span className="font-mono tabular-nums text-zinc-100 font-medium">
                        {srv.targetTimestampMs !== null
                          ? `${formatThailandTime(srv.targetTimestampMs)} น.`
                          : '--:--:--'}
                      </span>
                    </div>
                  </div>

                  {/* Mobile City Selector */}
                  <div className="grid grid-cols-4 gap-1.5">
                    {SERVER_CITIES.map((cityOption) => {
                      const isSelected = srv.city === cityOption;
                      return (
                        <button
                          key={cityOption}
                          type="button"
                          onClick={() => onChangeCity(srv.id, isSelected ? '' : cityOption)}
                          className={`min-h-[38px] px-1.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                            isSelected
                              ? 'bg-zinc-100 text-zinc-950 border-zinc-100 font-semibold'
                              : 'bg-zinc-950 text-zinc-400 border-zinc-800 hover:text-zinc-100'
                          }`}
                        >
                          {cityOption}
                        </button>
                      );
                    })}
                  </div>

                  {/* Mobile Action Row */}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onKillServer(srv.id)}
                      className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-display font-semibold text-white bg-red-600 hover:bg-red-500 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Crosshair className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Kill</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenCustomTime(srv.id)}
                      className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-zinc-200 bg-zinc-950 border border-zinc-700 hover:bg-zinc-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>กำหนดเวลา</span>
                    </button>

                    {srv.targetTimestampMs !== null && (
                      <button
                        type="button"
                        onClick={() => onResetServer(srv.id)}
                        aria-label={`รีเซ็ตเวลา ${srv.name}`}
                        className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-zinc-400 hover:text-zinc-100 bg-zinc-950 border border-zinc-800 rounded-lg transition-colors cursor-pointer"
                      >
                        <RotateCcw className="w-4 h-4" aria-hidden="true" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onDeleteServer(srv.id)}
                      aria-label={`ลบ ${srv.name}`}
                      className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-zinc-500 hover:text-red-400 bg-zinc-950 border border-zinc-800 rounded-lg transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>

                  {/* Mobile Note Input (Bottom of Server Card) */}
                  <div className="space-y-1">
                    <span className="block text-[11px] font-medium text-zinc-400">
                      หมายเหตุ (เวลาเจอคน)
                    </span>
                    <NoteInput
                      initialNote={srv.note}
                      serverName={srv.name}
                      disabled={!canEdit}
                      onSave={(note) => onUpdateNote(srv.id, note)}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Table View */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-zinc-800 bg-zinc-950/60 text-xs font-medium text-zinc-400">
                  <th className="py-3 pl-6 pr-3 whitespace-nowrap w-12">#</th>
                  <th className="py-3 px-3 whitespace-nowrap">Server</th>
                  <th className="py-3 px-3 whitespace-nowrap">เมือง</th>
                  <th className="py-3 px-3 whitespace-nowrap">เวลาที่กด Kill (ไทย)</th>
                  <th className="py-3 px-3 whitespace-nowrap">บอสเกิด</th>
                  <th className="py-3 px-3 whitespace-nowrap text-right">นับถอยหลัง</th>
                  <th className="py-3 px-3 whitespace-nowrap text-right">จัดการ</th>
                  <th className="py-3 pl-3 pr-6 whitespace-nowrap">หมายเหตุ</th>
                </tr>
              </thead>
            <tbody className="divide-y divide-zinc-800/80 text-sm">
              {filteredServers.map((srv, index) => {
                const status = getServerStatus(srv, nowMs);
                const remainingSec =
                  srv.targetTimestampMs !== null
                    ? Math.max(0, Math.ceil((srv.targetTimestampMs - nowMs) / 1000))
                    : srv.durationSeconds;
                const isEditing = editingId === srv.id;
                const queuePos = queue.length > 0 ? index % queue.length : -1;
                const assignedMember = queuePos >= 0 ? queue[queuePos] : null;

                return (
                  <tr key={srv.id} className="hover:bg-zinc-800/35 transition-colors">
                    <td className="py-3.5 pl-6 pr-3 font-mono tabular-nums text-xs text-zinc-500">
                      {String(index + 1).padStart(2, '0')}
                    </td>

                    <td className="py-3.5 px-3">
                      {isEditing ? (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <input
                            type="text"
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            aria-label="ชื่อ Server"
                            className="w-32 px-2 py-1 text-xs bg-zinc-950 border border-zinc-700 rounded text-zinc-100 focus:outline-none focus:ring-1 focus:ring-zinc-400"
                          />
                          <input
                            type="text"
                            value={editNote}
                            onChange={(e) => setEditNote(e.target.value)}
                            placeholder="หมายเหตุ"
                            aria-label="หมายเหตุ"
                            className="w-28 px-2 py-1 text-xs bg-zinc-950 border border-zinc-700 rounded text-zinc-100 focus:outline-none focus:ring-1 focus:ring-zinc-400"
                          />
                          <button
                            type="button"
                            onClick={() => saveEdit(srv.id)}
                            aria-label="บันทึก"
                            className="p-1 text-emerald-400 hover:bg-zinc-800 rounded cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            aria-label="ยกเลิก"
                            className="p-1 text-zinc-400 hover:bg-zinc-800 rounded cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2.5">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`whitespace-nowrap ${
                                  srv.tier === 'premium' ? PREMIUM_TEXT_CLASS : OFF_TEXT_CLASS
                                }`}
                              >
                                {srv.name}
                              </span>
                              <button
                                type="button"
                                onClick={() => startEdit(srv)}
                                aria-label={`แก้ไขชื่อ ${srv.name}`}
                                className="p-1 text-zinc-500 hover:text-zinc-200 rounded transition-colors cursor-pointer"
                              >
                                <Pencil className="w-3 h-3" aria-hidden="true" />
                              </button>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400 mt-0.5">
                              {assignedMember && (
                                <>
                                  <span
                                    className={
                                      index === 0
                                        ? 'text-emerald-400 font-semibold'
                                        : 'text-zinc-200 font-medium'
                                    }
                                  >
                                    คิวที่ {queuePos + 1} · {assignedMember.name}
                                  </span>
                                  <span>·</span>
                                </>
                              )}
                              <span
                                className={
                                  srv.tier === 'premium' ? PREMIUM_TEXT_CLASS : OFF_TEXT_CLASS
                                }
                              >
                                {srv.tier === 'premium' ? 'Premium' : 'Off'}
                              </span>
                              {srv.city && (
                                <>
                                  <span>·</span>
                                  <span className="text-zinc-100 font-medium">{srv.city}</span>
                                </>
                              )}
                              <span>·</span>
                              <span className="whitespace-nowrap">
                                {formatDurationTH(srv.durationSeconds)}
                              </span>
                            </div>
                          </div>
                        </div>
                      )}
                    </td>

                    <td className="py-3.5 px-3">
                      <div className="grid grid-cols-2 gap-1 w-[142px]">
                        {SERVER_CITIES.map((cityOption) => {
                          const isSelected = srv.city === cityOption;
                          return (
                            <button
                              key={cityOption}
                              type="button"
                              onClick={() =>
                                onChangeCity(srv.id, isSelected ? '' : cityOption)
                              }
                              className={`px-2 py-1 text-[11px] font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                                isSelected
                                  ? 'bg-zinc-100 text-zinc-950 border-zinc-100 font-semibold'
                                  : 'bg-zinc-950 text-zinc-400 border-zinc-800 hover:text-zinc-100 hover:border-zinc-700'
                              }`}
                            >
                              {cityOption}
                            </button>
                          );
                        })}
                      </div>
                    </td>

                    <td className="py-3.5 px-3 font-mono tabular-nums text-zinc-300 whitespace-nowrap">
                      {srv.killTimestampMs !== null
                        ? `${formatThailandTime(srv.killTimestampMs)} น.`
                        : '--:--:--'}
                    </td>

                    <td className="py-3.5 px-3 font-mono tabular-nums text-zinc-100 whitespace-nowrap">
                      {srv.targetTimestampMs !== null
                        ? `${formatThailandTime(srv.targetTimestampMs)} น.`
                        : '--:--:--'}
                    </td>

                    <td className="py-3.5 px-3 text-right whitespace-nowrap">
                      <div
                        className={`font-mono tabular-nums text-base font-bold ${
                          status === 'ready' || status === 'imminent'
                            ? 'text-emerald-400'
                            : status === 'warning'
                              ? 'text-yellow-400'
                              : status === 'counting'
                                ? 'text-red-400'
                                : 'text-zinc-500'
                        }`}
                      >
                        {status === 'ready' ? '00:00:00' : formatCountdownHMS(remainingSec)}
                      </div>
                      <div
                        className={`text-xs ${
                          status === 'ready' || status === 'imminent'
                            ? 'text-emerald-400'
                            : status === 'warning'
                              ? 'text-yellow-400'
                              : status === 'counting'
                                ? 'text-red-400'
                                : 'text-zinc-500'
                        }`}
                      >
                        {status === 'idle' && 'พร้อม Kill'}
                        {status === 'counting' && 'กำลังนับถอยหลัง'}
                        {status === 'warning' && 'ใกล้บอสเกิด'}
                        {status === 'imminent' && 'ต่ำกว่า 1 นาที'}
                        {status === 'ready' && 'บอสเกิดแล้ว'}
                      </div>
                    </td>

                    <td className="py-3.5 px-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => onKillServer(srv.id)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-display font-semibold text-white bg-red-600 hover:bg-red-500 rounded-lg transition-colors cursor-pointer"
                        >
                          <Crosshair className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Kill</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onOpenCustomTime(srv.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-zinc-200 bg-zinc-950 border border-zinc-700 hover:bg-zinc-800 rounded-lg transition-colors cursor-pointer"
                        >
                          <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>กำหนดเวลาเอง</span>
                        </button>

                        {srv.targetTimestampMs !== null && (
                          <button
                            type="button"
                            onClick={() => onResetServer(srv.id)}
                            aria-label={`รีเซ็ตเวลา ${srv.name}`}
                            title="รีเซ็ตเวลา"
                            className="p-2 text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 rounded-lg transition-colors cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => onDeleteServer(srv.id)}
                          aria-label={`ลบ ${srv.name}`}
                          title="ลบ Server"
                          className="p-2 text-zinc-500 hover:text-red-400 hover:bg-red-950/40 rounded-lg transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </td>

                    <td className="py-3.5 pl-3 pr-6 min-w-[170px]">
                      <NoteInput
                        initialNote={srv.note}
                        serverName={srv.name}
                        disabled={!canEdit}
                        onSave={(note) => onUpdateNote(srv.id, note)}
                      />
                    </td>
                  </tr>
                );
              })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
