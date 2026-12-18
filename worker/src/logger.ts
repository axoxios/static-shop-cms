import type { LogLevel } from './types';

const LEVEL_PRIORITY: Record<LogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40 };

function parseLogLevel(raw?: string): LogLevel {
  const n = (raw ?? 'info').trim().toLowerCase();
  return n === 'debug' || n === 'info' || n === 'warn' || n === 'error' ? n : 'info';
}

export interface Logger {
  debug(event: string, data?: Record<string, unknown>): void;
  info(event: string, data?: Record<string, unknown>): void;
  warn(event: string, data?: Record<string, unknown>): void;
  error(event: string, data?: Record<string, unknown>): void;
}

export function createLogger(rawLevel?: string): Logger {
  const threshold = LEVEL_PRIORITY[parseLogLevel(rawLevel)];
  function emit(level: LogLevel, event: string, data?: Record<string, unknown>) {
    if (LEVEL_PRIORITY[level] < threshold) return;
    const line = JSON.stringify({ ts: new Date().toISOString(), level, event, ...(data ?? {}) });
    if (level === 'error') console.error(line);
    else if (level === 'warn') console.warn(line);
    else console.log(line);
  }
  return {
    debug: (e, d) => emit('debug', e, d),
    info: (e, d) => emit('info', e, d),
    warn: (e, d) => emit('warn', e, d),
    error: (e, d) => emit('error', e, d),
  };
}
