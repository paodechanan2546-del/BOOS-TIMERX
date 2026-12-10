import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { KillLogEntry } from '../types/server';
import { formatDurationTH, formatThailandShortDateTime } from '../utils/thailandTime';

interface KillHistoryTableProps {
  logs: KillLogEntry[];
  selectedServerId: string;
  selectedServerName: string;
  onClearLogs: (scope: 'server' | 'all') => void;
}

export function KillHistoryTable({
  logs,
  selectedServerId,
  selectedServerName,
  onClearLogs,
}: KillHistoryTableProps) {
  const [scope, setScope] = useState<'server' | 'all'>('all');

  const visibleLogs =
    scope === 'server' && selectedServerId
      ? logs.filter((entry) => entry.serverId === selectedServerId)
      : logs;

  return (
    <section
      id="kill-history"
      className="bg-zinc-900/90 backdrop-blur-sm border border-zinc-800 rounded-xl overflow-hidden"
    >
      <div className="px-4 sm:px-6 py-4 border-b border-zinc-800 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-base font-semibold text-zinc-100">
            ประวัติการกด Kill (อ้างอิงเวลาประเทศไทย)
          </h3>
          <p className="text-xs text-zinc-400 mt-0.5">
            {scope === 'server' && selectedServerId
              ? `แสดงประวัติของ ${selectedServerName} (${visibleLogs.length} รายการ)`
              : `แสดงประวัติทุก Server (${visibleLogs.length} รายการ)`}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-zinc-950 border border-zinc-800 rounded-lg">
            <button
              type="button"
              onClick={() => setScope('all')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                scope === 'all'
                  ? 'bg-zinc-800 text-zinc-100'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              ทุก Server
            </button>
            {selectedServerId && (
              <button
                type="button"
                onClick={() => setScope('server')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  scope === 'server'
                    ? 'bg-zinc-800 text-zinc-100'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                เฉพาะ Server นี้
              </button>
            )}
          </div>

          {visibleLogs.length > 0 && (
            <button
              type="button"
              onClick={() => onClearLogs(scope)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-zinc-400 hover:text-red-400 hover:bg-red-950/40 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>ล้างประวัติ</span>
            </button>
          )}
        </div>
      </div>

      {visibleLogs.length === 0 ? (
        <div className="px-6 py-10 text-center">
          <p className="text-sm text-zinc-400">
            ยังไม่มีประวัติการกด Kill — กดปุ่ม Kill เพื่อเริ่มนับเวลาและบันทึกข้อมูล
          </p>
        </div>
      ) : (
        <>
          <div className="md:hidden divide-y divide-zinc-800/70">
            {visibleLogs.slice(0, 30).map((entry) => (
              <div key={entry.id} className="p-4 space-y-1.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-sm text-zinc-100">{entry.serverName}</span>
                  <span className="text-zinc-400">
                    {entry.source === 'kill' ? 'คลิก Kill' : 'แก้ไขเวลา'} ·{' '}
                    {formatDurationTH(entry.durationSeconds)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 font-mono tabular-nums">
                  <span className="text-zinc-400">
                    Kill: {formatThailandShortDateTime(entry.killTimestampMs)}
                  </span>
                  <span className="text-zinc-100 font-medium">
                    เกิด: {formatThailandShortDateTime(entry.targetTimestampMs)}
                  </span>
                </div>
              </div>
            ))}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-zinc-800 bg-zinc-950/60 text-xs font-medium text-zinc-400">
                <th className="py-2.5 px-6 whitespace-nowrap">Server</th>
                <th className="py-2.5 px-4 whitespace-nowrap">เวลา Kill (เวลาไทย)</th>
                <th className="py-2.5 px-4 whitespace-nowrap">บอสเกิด</th>
                <th className="py-2.5 px-4 whitespace-nowrap text-right">ระยะเวลา</th>
                <th className="py-2.5 px-6 whitespace-nowrap text-right">ที่มา</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/70 text-sm">
              {visibleLogs.slice(0, 30).map((entry) => (
                <tr key={entry.id} className="hover:bg-zinc-800/40 transition-colors">
                  <td className="py-2.5 px-6 font-medium text-zinc-100 whitespace-nowrap">
                    {entry.serverName}
                  </td>
                  <td className="py-2.5 px-4 font-mono tabular-nums text-zinc-300 whitespace-nowrap">
                    {formatThailandShortDateTime(entry.killTimestampMs)}
                  </td>
                  <td className="py-2.5 px-4 font-mono tabular-nums text-zinc-100 font-medium whitespace-nowrap">
                    {formatThailandShortDateTime(entry.targetTimestampMs)}
                  </td>
                  <td className="py-2.5 px-4 font-mono tabular-nums text-zinc-400 text-right whitespace-nowrap">
                    {formatDurationTH(entry.durationSeconds)}
                  </td>
                  <td className="py-2.5 px-6 text-right text-xs text-zinc-400 whitespace-nowrap">
                    {entry.source === 'kill' ? 'คลิก Kill' : 'แก้ไขเวลา'}
                  </td>
                </tr>
              ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
