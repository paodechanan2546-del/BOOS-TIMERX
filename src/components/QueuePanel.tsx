import { FormEvent, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus, RotateCw, Trash2, X } from 'lucide-react';
import { QueueMember } from '../types/server';

interface QueuePanelProps {
  queue: QueueMember[];
  onAddNames: (names: string[]) => void;
  onRotateNext: () => void;
  onMoveItem: (index: number, direction: 'up' | 'down') => void;
  onRemoveItem: (id: string) => void;
  onClearQueue: () => void;
}

export function QueuePanel({
  queue,
  onAddNames,
  onRotateNext,
  onMoveItem,
  onRemoveItem,
  onClearQueue,
}: QueuePanelProps) {
  const [nameInput, setNameInput] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const parts = nameInput
      .split(/[,/\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);

    if (parts.length === 0) {
      setError('กรุณาพิมพ์ชื่อที่ต้องการเพิ่มเข้าคิว');
      return;
    }

    setError('');
    onAddNames(parts);
    setNameInput('');
  };

  return (
    <section
      id="queue-panel"
      className="bg-zinc-900/90 backdrop-blur-sm border border-zinc-800 rounded-xl p-4 sm:p-6 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-semibold text-zinc-100 tabular-nums">
            ลำดับคิวในช่อง Server ({queue.length} คน)
          </h2>
          <p className="text-xs text-zinc-400 mt-0.5">
            เมื่อกด Kill ที่ Server ลำดับคิวจะขยับเลื่อนให้อัตโนมัติ (คั่นหลายคนด้วย ,)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {queue.length > 1 && (
            <button
              type="button"
              onClick={onRotateNext}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-950 bg-zinc-100 hover:bg-white rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>ส่งต่อคิวถัดไป</span>
            </button>
          )}
          {queue.length > 0 && (
            <button
              type="button"
              onClick={onClearQueue}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-400 hover:text-red-400 hover:bg-red-950/40 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>ล้างคิว</span>
            </button>
          )}
        </div>
      </div>

      {/* Name Input Form */}
      <form onSubmit={handleSubmit} className="space-y-1.5">
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
          <input
            type="text"
            value={nameInput}
            onChange={(e) => {
              setNameInput(e.target.value);
              if (error) setError('');
            }}
            placeholder="พิมพ์ชื่อเข้าคิว เช่น ก้อง, มิน, ต้น..."
            aria-label="เพิ่มชื่อเข้าลำดับคิว"
            className="flex-1 min-w-[200px] px-3.5 py-2 text-sm bg-zinc-950 border border-zinc-800 rounded-lg text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-zinc-400 focus:border-transparent"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-zinc-950 bg-zinc-100 hover:bg-white rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>เพิ่มชื่อ</span>
          </button>
        </div>
        {error && <p className="text-xs text-red-400">{error}</p>}
      </form>

      {/* Compact Ordered Queue Strip */}
      {queue.length > 0 && (
        <div className="pt-2 border-t border-zinc-800 flex flex-wrap items-center gap-2">
          {queue.map((member, index) => (
            <div
              key={member.id}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs ${
                index === 0
                  ? 'bg-zinc-800 border-zinc-600 text-zinc-100'
                  : 'bg-zinc-950 border-zinc-800 text-zinc-300'
              }`}
            >
              <span className="font-mono tabular-nums text-zinc-400">{index + 1}.</span>
              <span className={index === 0 ? 'font-semibold text-emerald-400' : 'font-medium'}>
                {member.name}
              </span>
              <div className="inline-flex items-center ml-1 border-l border-zinc-800 pl-1">
                <button
                  type="button"
                  disabled={index === 0}
                  onClick={() => onMoveItem(index, 'up')}
                  aria-label={`เลื่อน ${member.name} ไปด้านหน้า`}
                  className="p-0.5 text-zinc-500 hover:text-zinc-100 disabled:opacity-25 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  disabled={index === queue.length - 1}
                  onClick={() => onMoveItem(index, 'down')}
                  aria-label={`เลื่อน ${member.name} ไปด้านหลัง`}
                  className="p-0.5 text-zinc-500 hover:text-zinc-100 disabled:opacity-25 cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onRemoveItem(member.id)}
                  aria-label={`ลบ ${member.name}`}
                  className="p-0.5 text-zinc-500 hover:text-red-400 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
