import { FormEvent, useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { SERVER_CITIES, ServerCity, ServerTier, ServerTimer } from '../types/server';

export const MAX_SERVERS = 50;

interface NewServerPayload {
  name: string;
  tier: ServerTier;
  serverNumber: number | null;
  city: ServerCity;
  note: string;
  durationSeconds: number;
}

interface AddServerModalProps {
  isOpen: boolean;
  existingServers: ServerTimer[];
  onClose: () => void;
  onAddServers: (items: NewServerPayload[]) => void;
}

const HOUR_OPTIONS = Array.from({ length: 25 }, (_, i) => i);
const MINUTE_OPTIONS = Array.from({ length: 61 }, (_, i) => i);
const SERVER_NUMBERS = Array.from({ length: MAX_SERVERS }, (_, i) => i + 1);

export function AddServerModal({
  isOpen,
  existingServers,
  onClose,
  onAddServers,
}: AddServerModalProps) {
  const [tier, setTier] = useState<ServerTier>('premium');
  const [city, setCity] = useState<ServerCity>('');
  const [selectedNumbers, setSelectedNumbers] = useState<number[]>([]);
  const [customName, setCustomName] = useState('');
  const [note, setNote] = useState('');
  const [durationHours, setDurationHours] = useState(1);
  const [durationMinutes, setDurationMinutes] = useState(0);
  const [error, setError] = useState('');

  const remainingCapacity = Math.max(0, MAX_SERVERS - existingServers.length);
  const usedNumbers = new Set(
    existingServers.map((s) => s.serverNumber).filter((n): n is number => n !== null)
  );

  useEffect(() => {
    if (isOpen) {
      const firstAvailable = SERVER_NUMBERS.find((n) => !usedNumbers.has(n));
      setSelectedNumbers(firstAvailable && remainingCapacity > 0 ? [firstAvailable] : []);
      setCustomName('');
      setNote('');
      setError('');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const tierLabel = tier === 'premium' ? 'Premium' : 'Off';

  const toggleNumber = (num: number) => {
    if (usedNumbers.has(num)) return;
    setError('');
    setSelectedNumbers((prev) => {
      if (prev.includes(num)) {
        return prev.filter((n) => n !== num);
      }
      if (prev.length >= remainingCapacity) {
        setError(`เพิ่มได้สูงสุด ${MAX_SERVERS} เซิฟ (เหลือที่ว่าง ${remainingCapacity} เซิฟ)`);
        return prev;
      }
      return [...prev, num].sort((a, b) => a - b);
    });
  };

  const handleSelectAllAvailable = () => {
    setError('');
    const available = SERVER_NUMBERS.filter((n) => !usedNumbers.has(n)).slice(0, remainingCapacity);
    setSelectedNumbers(available);
  };

  const handleClearSelection = () => {
    setSelectedNumbers([]);
    setError('');
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (remainingCapacity <= 0) {
      setError(`ครบจำนวนสูงสุด ${MAX_SERVERS} เซิฟแล้ว`);
      return;
    }

    const durationSeconds = durationHours * 3600 + durationMinutes * 60;
    if (durationSeconds <= 0) {
      setError('กรุณาเลือกเวลานับถอยหลังอย่างน้อย 1 นาที');
      return;
    }

    const trimmedCustom = customName.trim();
    if (selectedNumbers.length === 0 && !trimmedCustom) {
      setError('กรุณาเลือกหมายเลขเซิฟ (1–50) หรือระบุชื่อ Server');
      return;
    }

    if (selectedNumbers.length > 0) {
      const payloads: NewServerPayload[] = selectedNumbers.slice(0, remainingCapacity).map((num) => ({
        name:
          selectedNumbers.length === 1 && trimmedCustom
            ? trimmedCustom
            : `${tierLabel} ${num}`,
        tier,
        serverNumber: num,
        city,
        note: note.trim(),
        durationSeconds,
      }));
      onAddServers(payloads);
    } else {
      onAddServers([
        {
          name: trimmedCustom,
          tier,
          serverNumber: null,
          city,
          note: note.trim(),
          durationSeconds,
        },
      ]);
    }

    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 px-4 py-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-server-title"
    >
      <div className="w-full max-w-xl bg-zinc-900 border border-zinc-800 rounded-xl shadow-2xl overflow-hidden my-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800">
          <div>
            <h2 id="add-server-title" className="font-display text-base font-semibold text-zinc-100">
              เพิ่ม Server (ทั้งหมด {existingServers.length}/{MAX_SERVERS} เซิฟ)
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              เลือกประเภท Server เป็น Premium หรือ Off และหมายเลขเซิฟ 1–50 (เพิ่มแล้วจะเริ่มนับถอยหลังทันที)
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
          {/* Tier / Name Type Switch */}
          <div className="space-y-2">
            <span className="block text-sm font-medium text-zinc-200">
              เลือกชื่อ / ประเภท Server
            </span>
            <div className="grid grid-cols-2 gap-2 p-1 bg-zinc-950 border border-zinc-800 rounded-lg">
              <button
                type="button"
                onClick={() => setTier('premium')}
                className={`py-2.5 px-4 text-sm font-display font-bold rounded-md border transition-colors cursor-pointer ${
                  tier === 'premium'
                    ? 'bg-amber-400/15 border-amber-300 text-amber-300 [text-shadow:0_0_10px_rgba(251,191,36,0.8)]'
                    : 'border-transparent text-amber-300/75 hover:text-amber-300'
                }`}
              >
                Premium
              </button>
              <button
                type="button"
                onClick={() => setTier('off')}
                className={`py-2.5 px-4 text-sm font-display font-bold rounded-md border transition-colors cursor-pointer ${
                  tier === 'off'
                    ? 'bg-zinc-800 border-zinc-200 text-white'
                    : 'border-transparent text-white/75 hover:text-white'
                }`}
              >
                Off
              </button>
            </div>
          </div>

          {/* City Selector */}
          <div className="space-y-2">
            <span className="block text-sm font-medium text-zinc-200">
              เลือกเมือง (ไม่บังคับ)
            </span>
            <div className="grid grid-cols-4 gap-2">
              {SERVER_CITIES.map((c) => {
                const active = city === c;
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCity(active ? '' : c)}
                    className={`py-2 px-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-zinc-100 text-zinc-950 border-zinc-100 font-semibold'
                        : 'bg-zinc-950 text-zinc-300 border-zinc-800 hover:bg-zinc-800 hover:border-zinc-700'
                    }`}
                  >
                    {c}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 50-Server Number Grid */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-medium text-zinc-200">
                เลือกหมายเลขเซิฟ (1 – 50)
              </span>
              <div className="flex items-center gap-3 text-xs">
                <button
                  type="button"
                  onClick={handleSelectAllAvailable}
                  disabled={remainingCapacity === 0}
                  className="font-medium text-zinc-200 hover:text-white underline underline-offset-2 disabled:opacity-40 cursor-pointer"
                >
                  เลือกทั้งหมด ({remainingCapacity})
                </button>
                {selectedNumbers.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearSelection}
                    className="text-zinc-400 hover:text-zinc-100 cursor-pointer"
                  >
                    ล้างที่เลือก
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5">
              {SERVER_NUMBERS.map((num) => {
                const isUsed = usedNumbers.has(num);
                const isSelected = selectedNumbers.includes(num);
                return (
                  <button
                    key={num}
                    type="button"
                    disabled={isUsed}
                    onClick={() => toggleNumber(num)}
                    title={isUsed ? `เซิฟ ${num} ถูกเพิ่มแล้ว` : `${tierLabel} ${num}`}
                    className={`h-9 text-xs font-mono tabular-nums font-medium rounded-md border transition-colors ${
                      isUsed
                        ? 'bg-zinc-950 text-zinc-700 border-zinc-900 cursor-not-allowed line-through'
                        : isSelected
                          ? 'bg-red-600 text-white border-red-600 cursor-pointer'
                          : 'bg-zinc-950 text-zinc-300 border-zinc-800 hover:bg-zinc-800 hover:border-zinc-700 cursor-pointer'
                    }`}
                  >
                    {num}
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-zinc-400">
              {selectedNumbers.length > 0
                ? `กำลังเลือก ${selectedNumbers.length} เซิฟ: ${selectedNumbers
                    .slice(0, 6)
                    .map((n) => `${tierLabel} ${n}`)
                    .join(', ')}${selectedNumbers.length > 6 ? ` และอีก ${selectedNumbers.length - 6} เซิฟ` : ''}`
                : 'คลิกเลือกได้ทีละเซิฟหรือหลายเซิฟพร้อมกัน (สูงสุด 50 เซิฟ)'}
            </p>
          </div>

          {/* Optional Custom Name & Note & Duration */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="new-server-name" className="block text-xs font-medium text-zinc-300">
                ชื่อกำหนดเอง (ไม่บังคับ)
              </label>
              <input
                id="new-server-name"
                type="text"
                value={customName}
                onChange={(e) => {
                  setCustomName(e.target.value);
                  if (error) setError('');
                }}
                placeholder={
                  selectedNumbers.length === 1
                    ? `${tierLabel} ${selectedNumbers[0]}`
                    : `${tierLabel} (ตั้งชื่ออัตโนมัติ)`
                }
                disabled={selectedNumbers.length > 1}
                className="w-full px-3 py-2 text-sm bg-zinc-950 border border-zinc-800 rounded-lg text-zinc-100 placeholder:text-zinc-500 disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-zinc-400"
              />
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-zinc-300">
                ระยะเวลานับถอยหลัง (0–24 ชม. / 0–60 น.)
              </span>
              <div className="grid grid-cols-2 gap-2">
                <select
                  aria-label="ชั่วโมงนับถอยหลัง"
                  value={durationHours}
                  onChange={(e) => {
                    setDurationHours(Number(e.target.value));
                    if (error) setError('');
                  }}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-zinc-950 border border-zinc-800 rounded-lg text-zinc-100 focus:outline-none focus:ring-2 focus:ring-zinc-400 cursor-pointer"
                >
                  {HOUR_OPTIONS.map((h) => (
                    <option key={h} value={h}>
                      {String(h).padStart(2, '0')} ชม.
                    </option>
                  ))}
                </select>
                <select
                  aria-label="นาทีนับถอยหลัง"
                  value={durationMinutes}
                  onChange={(e) => {
                    setDurationMinutes(Number(e.target.value));
                    if (error) setError('');
                  }}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-zinc-950 border border-zinc-800 rounded-lg text-zinc-100 focus:outline-none focus:ring-2 focus:ring-zinc-400 cursor-pointer"
                >
                  {MINUTE_OPTIONS.map((m) => (
                    <option key={m} value={m}>
                      {String(m).padStart(2, '0')} น.
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="new-server-note" className="block text-xs font-medium text-zinc-300">
              หมายเหตุเพิ่มเติม (ไม่บังคับ)
            </label>
            <input
              id="new-server-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="เช่น World Boss, Map A"
              className="w-full px-3 py-2 text-sm bg-zinc-950 border border-zinc-800 rounded-lg text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-zinc-400"
            />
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
              disabled={remainingCapacity <= 0}
              className="px-5 py-2 text-sm font-medium text-zinc-950 bg-zinc-100 rounded-lg hover:bg-white disabled:opacity-40 transition-colors cursor-pointer"
            >
              {selectedNumbers.length > 1
                ? `เพิ่ม ${selectedNumbers.length} เซิฟ`
                : 'เพิ่ม Server'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
