export const THAILAND_TIMEZONE = 'Asia/Bangkok';
const TH_OFFSET_MS = 7 * 60 * 60 * 1000;

/**
 * Extracts numeric { hours, minutes, seconds } strictly in Thailand Time (Asia/Bangkok, UTC+7).
 */
export function getThailandTimeParts(epochMs: number): {
  hours: number;
  minutes: number;
  seconds: number;
} {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: THAILAND_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(new Date(epochMs));

  const getPart = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
  const rawHour = Number(getPart('hour'));
  return {
    hours: rawHour === 24 ? 0 : rawHour,
    minutes: Number(getPart('minute')),
    seconds: Number(getPart('second')),
  };
}

/**
 * Formats an epoch timestamp (ms) into HH:mm:ss strictly in Thailand Time (Asia/Bangkok, UTC+7).
 */
export function formatThailandTime(epochMs: number): string {
  const { hours, minutes, seconds } = getThailandTimeParts(epochMs);
  return [hours, minutes, seconds].map((n) => String(n).padStart(2, '0')).join(':');
}

/**
 * Formats an epoch timestamp (ms) into a concise Thai date string in Asia/Bangkok.
 */
export function formatThailandDate(epochMs: number): string {
  return new Intl.DateTimeFormat('th-TH', {
    timeZone: THAILAND_TIMEZONE,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(epochMs));
}

/**
 * Formats an epoch timestamp (ms) into compact DD/MM HH:mm:ss in Asia/Bangkok.
 */
export function formatThailandShortDateTime(epochMs: number): string {
  const datePart = new Intl.DateTimeFormat('en-GB', {
    timeZone: THAILAND_TIMEZONE,
    day: '2-digit',
    month: '2-digit',
  }).format(new Date(epochMs));
  return `${datePart} ${formatThailandTime(epochMs)}`;
}

/**
 * Formats a total number of seconds into HH:MM:SS (supports >24h cleanly).
 */
export function formatCountdownHMS(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(clamped / 3600);
  const minutes = Math.floor((clamped % 3600) / 60);
  const seconds = clamped % 60;

  return [hours, minutes, seconds]
    .map((unit) => String(unit).padStart(2, '0'))
    .join(':');
}

/**
 * Formats duration in readable Thai text (e.g. "1 ชั่วโมง", "45 นาที", "1 ชม. 30 น.").
 */
export function formatDurationTH(totalSeconds: number): string {
  const clamped = Math.max(0, Math.round(totalSeconds));
  const hours = Math.floor(clamped / 3600);
  const minutes = Math.floor((clamped % 3600) / 60);
  const seconds = clamped % 60;

  if (hours > 0 && minutes === 0 && seconds === 0) {
    return `${hours} ชั่วโมง`;
  }
  const parts: string[] = [];
  if (hours > 0) parts.push(`${hours} ชม.`);
  if (minutes > 0) parts.push(`${minutes} นาที`);
  if (seconds > 0 && hours === 0) parts.push(`${seconds} วินาที`);
  if (seconds > 0 && hours > 0) parts.push(`${seconds} วิ`);
  return parts.length > 0 ? parts.join(' ') : '0 วินาที';
}

/**
 * Parses an "HH:MM" or "HH:MM:SS" string into { hours, minutes, seconds } or null if invalid.
 */
export function parseTimeString(value: string): { hours: number; minutes: number; seconds: number } | null {
  const trimmed = value.trim();
  const match = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(trimmed);
  if (!match) return null;

  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  const seconds = match[3] !== undefined ? Number(match[3]) : 0;

  if (
    Number.isNaN(hours) ||
    Number.isNaN(minutes) ||
    Number.isNaN(seconds) ||
    hours < 0 ||
    hours > 23 ||
    minutes < 0 ||
    minutes > 59 ||
    seconds < 0 ||
    seconds > 59
  ) {
    return null;
  }

  return { hours, minutes, seconds };
}

/**
 * Converts a Thailand wall-clock time (today in Asia/Bangkok) into UTC epoch ms.
 */
function buildThailandEpochToday(hours: number, minutes: number, seconds: number, referenceNowMs: number): number {
  const thNow = new Date(referenceNowMs + TH_OFFSET_MS);
  const year = thNow.getUTCFullYear();
  const month = thNow.getUTCMonth();
  const day = thNow.getUTCDate();
  return Date.UTC(year, month, day, hours, minutes, seconds) - TH_OFFSET_MS;
}

/**
 * Resolves a Kill time entered in Thailand time (HH:mm:ss).
 * If the entered time is far ahead of current Thailand time (e.g. entered 23:50 when it's 00:10),
 * it resolves to yesterday in Thailand time.
 */
export function resolveThailandKillEpochMs(
  hours: number,
  minutes: number,
  seconds: number,
  referenceNowMs: number
): number {
  const todayCandidate = buildThailandEpochToday(hours, minutes, seconds, referenceNowMs);
  if (todayCandidate > referenceNowMs + 4 * 3600 * 1000) {
    return todayCandidate - 24 * 3600 * 1000;
  }
  return todayCandidate;
}

/**
 * Resolves a Target/End time entered in Thailand time (HH:mm:ss).
 * If the entered time has already passed today in Thailand time,
 * it rolls forward to tomorrow in Thailand time.
 */
export function resolveThailandTargetEpochMs(
  hours: number,
  minutes: number,
  seconds: number,
  referenceNowMs: number
): number {
  const todayCandidate = buildThailandEpochToday(hours, minutes, seconds, referenceNowMs);
  if (todayCandidate <= referenceNowMs) {
    return todayCandidate + 24 * 3600 * 1000;
  }
  return todayCandidate;
}
