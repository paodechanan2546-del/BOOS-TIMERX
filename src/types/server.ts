export type ServerTier = 'premium' | 'off';

export const SERVER_CITIES = ['Campost', 'Norad', 'Airport', 'Crystal'] as const;
export type ServerCity = (typeof SERVER_CITIES)[number] | '';

export interface ServerTimer {
  id: string;
  name: string;
  tier: ServerTier;
  serverNumber: number | null;
  city: ServerCity;
  durationSeconds: number;
  killTimestampMs: number | null;
  targetTimestampMs: number | null;
  note: string;
}

export interface KillLogEntry {
  id: string;
  serverId: string;
  serverName: string;
  killTimestampMs: number;
  targetTimestampMs: number;
  durationSeconds: number;
  source: 'kill' | 'manual';
}

export type ServerStatus = 'idle' | 'counting' | 'warning' | 'imminent' | 'ready';

export type ServerFilter = 'all' | 'active' | 'ready' | 'premium' | 'off';

export interface QueueMember {
  id: string;
  name: string;
  position: number;
  addedAtMs: number;
}
