import { FormEvent, useEffect, useState } from 'react';
import { RotateCcw, X } from 'lucide-react';
import { ServerTimer } from '../types/server';
import {
  formatDurationTH,
  getThailandTimeParts,
  resolveThailandKillEpochMs,
  resolveThailandTargetEpochMs,
} from '../utils/thailandTime';

interface CustomTimeModalProps {
  server: ServerTimer | null;
  nowMs: number;
  onClose: () => void;
  onSetCustomDuration: (serverId: string, durationSeconds: number) => void;
  onSetKillTimeThailand: (serverId: string, killTimestampMs: number) => void;
  onSetTargetTimeThailand: (serverId: string, targetTimestampMs: number) => void;
}

type CustomMode = 'target_time' | 'kill_time' | 'duration';

interface TimePartsHM {
  hours: number;
  minutes: number;
}

const HOUR_OPTIONS = Array.from({ length: 25 }, (_, i) => i); // 0 - 24
const MINUTE_OPTIONS = Array.from({ length: 61 }, (_, i) => i); // 0 - 60

const pad2 = (n: number) => String(n).padStart(2, '0');

export function CustomTimeModal({
  server,
  nowMs,
  onClose,
  onSetCustomDuration,
  onSetKillTimeThailand,
  onSetTargetTimeThailand,
}: CustomTimeModalProps) {
  const [mode, setMode] = useState<CustomMode>('target_time');
  const [targetParts, setTargetParts] = useState<TimePartsHM>({ hours: 0, minutes: 0 });
  const [killParts, setKillParts] = useState<TimePartsHM>({ hours: 0, minutes: 0 });
  const [durationParts, setDurationParts] = useState<TimePartsHM>({ hours: 1, minutes: 0 });
  const [error, setError] = useState('');

  useEffect(() => {
    if (!server) return;
    setError('');
    setMode('target_time');

    const now = Date.now();
    const initialKillEpoch = server.killTimestampMs ?? now;
    const initialTargetEpoch = server.targetTimestampMs ?? now + server.durationSeconds * 1000;

    const killHM = getThailandTimeParts(initialKillEpoch);
    const targetHM = getThailandTimeParts(initialTargetEpoch);
    setKillParts({ hours: killHM.hours, minutes: killHM.minutes });
    setTargetParts({ hours: targetHM.hours, minutes: targetHM.minutes });

    const h = Math.min(24, Math.floor(server.durationSeconds / 3600));
    const m = Math.min(60, Math.floor((server.durationSeconds % 3600) / 60));
    setDurationParts({ hours: h, minutes: m });
  }, [server?.id]);

  if (!server) return null;

  const activeParts =
    mode === 'target_time' ? targetParts : mode === 'kill_time' ? killParts : durationParts;

  const updateActiveParts = (patch: Partial<TimePartsHM>) => {
    if (error) setError('');
    if (mode === 'target_time') {
      setTargetParts((prev) => ({ ...prev, ...patch }));
    } else if (mode === 'kill_time') {
      setKillParts((prev) => ({ ...prev, ...patch }));
    } else {
      setDurationParts((prev) => ({ ...prev, ...patch }));
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError('');

    if (mode === 'target_time') {
      const resolvedTargetMs = resolveThailandTargetEpochMs(
        targetParts.hours,
        targetParts.minutes,
        0,
        nowMs
      );
      onSetTargetTimeThailand(server.id, resolvedTargetMs);
      onClose();
      return;
    }

    if (mode === 'kill_time') {
      const resolvedKillMs = resolveThailandKillEpochMs(
        killParts.hours,
        killParts.minutes,
        0,
        nowMs
      );
      onSetKillTimeThailand(server.id, resolvedKillMs);
      onClose();
      return;
    }

    const totalSeconds = durationParts.hours * 3600 + durationParts.minutes * 60;
    if (totalSeconds <= 0) {
      setError('กรุณาเลือกระยะเวลาอย่างน้อย 1 นาที');
      return;
    }
    onSetCustomDuration(server.id, totalSeconds);
    onClose();
  };

  const handleQuickReset = () => {
    setError('');
    if (mode === 'target_time') {
      const hm = getThailandTimeParts(Date.now() + server.durationSeconds * 1000);
      setTargetParts({ hours: hm.hours, minutes: hm.minutes });
    } else if (mode === 'kill_time') {
      const hm = getThailandTimeParts(Date.now());
      setKillParts({ hours: hm.hours, minutes: hm.minutes });
    } else {
      setDurationParts({ hours: 1, minutes: 0 });
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 px-4 py-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="custom-time-title"
    >
      <div className="w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-xl shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800">
          <div>
            <h2 id="custom-time-title" className="font-display text-base font-semibold text-zinc-100">
              กำหนดเวลาเอง — {server.name}
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              อ้างอิงเวลาประเทศไทย (UTC+7) · ค่าเริ่มต้น {formatDurationTH(server.durationSeconds)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="p-1.5 text-zinc-400 hover:text-zinc-100 rounded-md transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {/* Mode Tabs */}
          <div className="grid grid-cols-3 gap-1 p-1 bg-zinc-950 border border-zinc-800 rounded-lg">
            <button
              type="button"
              onClick={() => {
                setMode('target_time');
                setError('');
              }}
              className={`px-2 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                mode === 'target_time'
                  ? 'bg-zinc-800 text-zinc-100'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              เวลาบอสเกิด
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('kill_time');
                setError('');
              }}
              className={`px-2 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                mode === 'kill_time'
                  ? 'bg-zinc-800 text-zinc-100'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              เวลาที่กด Kill
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('duration');
                setError('');
              }}
              className={`px-2 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                mode === 'duration'
                  ? 'bg-zinc-800 text-zinc-100'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              ระยะเวลานับ
            </button>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium text-zinc-200">
                {mode === 'target_time' && 'เลือกเวลาบอสเกิด (0–24 ชม. / 0–60 น.)'}
                {mode === 'kill_time' && 'เลือกเวลาที่กด Kill (0–24 ชม. / 0–60 น.)'}
                {mode === 'duration' && 'เลือกระยะเวลานับ (0–24 ชม. / 0–60 น.)'}
              </span>
              <button
                type="button"
                onClick={handleQuickReset}
                className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-zinc-100 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" aria-hidden="true" />
                <span>
                  {mode === 'target_time'
                    ? '+1 ชม. จากตอนนี้'
                    : mode === 'kill_time'
                      ? 'เวลาไทยตอนนี้'
                      : 'คืนค่า 1 ชั่วโมง'}
                </span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="select-hours" className="block text-xs text-zinc-400">
                  ชั่วโมง (0–24)
                </label>
                <select
                  id="select-hours"
                  value={activeParts.hours}
                  onChange={(e) => updateActiveParts({ hours: Number(e.target.value) })}
                  className="w-full px-3 py-2.5 text-sm font-mono tabular-nums bg-zinc-950 border border-zinc-800 rounded-lg text-zinc-100 focus:outline-none focus:ring-2 focus:ring-zinc-400 cursor-pointer"
                >
                  {HOUR_OPTIONS.map((h) => (
                    <option key={h} value={h}>
                      {pad2(h)} ชม.
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor="select-minutes" className="block text-xs text-zinc-400">
                  นาที (0–60)
                </label>
                <select
                  id="select-minutes"
                  value={activeParts.minutes}
                  onChange={(e) => updateActiveParts({ minutes: Number(e.target.value) })}
                  className="w-full px-3 py-2.5 text-sm font-mono tabular-nums bg-zinc-950 border border-zinc-800 rounded-lg text-zinc-100 focus:outline-none focus:ring-2 focus:ring-zinc-400 cursor-pointer"
                >
                  {MINUTE_OPTIONS.map((m) => (
                    <option key={m} value={m}>
                      {pad2(m)} น.
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="px-3.5 py-2.5 bg-zinc-950 border border-zinc-800/80 rounded-lg flex items-center justify-between text-xs">
              <span className="text-zinc-400">
                {mode === 'target_time'
                  ? 'เวลาที่เลือก'
                  : mode === 'kill_time'
                    ? 'เวลาที่กด Kill'
                    : 'ระยะเวลานับถอยหลัง'}
              </span>
              <span className="font-mono tabular-nums text-sm font-semibold text-zinc-100">
                {mode === 'duration'
                  ? `${pad2(activeParts.hours)} ชม. ${pad2(activeParts.minutes)} น.`
                  : `${pad2(activeParts.hours)}:${pad2(activeParts.minutes)} น.`}
              </span>
            </div>

            <p className="text-xs text-zinc-400">
              {mode === 'target_time' &&
                'เลือกเวลาตามนาฬิกาประเทศไทยที่บอสเกิด (หากเวลาผ่านไปแล้ววันนี้จะนับเป็นวันถัดไป)'}
              {mode === 'kill_time' &&
                `ระบบจะบวกเพิ่ม ${formatDurationTH(server.durationSeconds)} จากเวลาที่เลือกเพื่อคำนวณเวลาบอสเกิด`}
              {mode === 'duration' &&
                'ปรับระยะเวลาสำหรับรอบถัดไป (หากกำลังนับอยู่จะอัปเดตเวลาบอสเกิดให้ทันที)'}
            </p>
          </div>

          {error && <p className="text-xs font-medium text-red-400">{error}</p>}

          <div className="pt-2 flex items-center justify-end gap-3 border-t border-zinc-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-zinc-300 bg-zinc-950 border border-zinc-700 rounded-lg hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-sm font-medium text-zinc-950 bg-zinc-100 rounded-lg hover:bg-white transition-colors cursor-pointer"
            >
              บันทึกเวลา
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
