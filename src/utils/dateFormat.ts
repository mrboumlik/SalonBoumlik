import { useEffect, useState } from 'react';
import { safeStorageGet, safeStorageSet } from './safeBrowser';

export type TimeFormatMode = '24h' | '12h';

export const TIME_FORMAT_STORAGE_KEY = 'salon_boumlik_time_format';
const TIME_FORMAT_CHANGE_EVENT = 'salon-boumlik:time-format-changed';
const SALON_TIMEZONE = 'Africa/Casablanca';

const pad2 = (n: number): string => String(Math.trunc(n)).padStart(2, '0');

export function getTimeFormatMode(): TimeFormatMode {
  try {
    const raw = safeStorageGet(TIME_FORMAT_STORAGE_KEY, 'local');
    return raw === '12h' ? '12h' : '24h';
  } catch {
    return '24h';
  }
}

export function setTimeFormatMode(mode: TimeFormatMode): void {
  const normalized: TimeFormatMode = mode === '12h' ? '12h' : '24h';
  try {
    safeStorageSet(TIME_FORMAT_STORAGE_KEY, normalized, 'local');
  } catch {
    // Ignore storage access errors in restricted environments
  }
  if (typeof window !== 'undefined') {
    try {
      window.dispatchEvent(
        new CustomEvent<TimeFormatMode>(TIME_FORMAT_CHANGE_EVENT, {
          detail: normalized,
        })
      );
    } catch {
      // Ignore event dispatch errors
    }
  }
}

export function useTimeFormatMode(): [TimeFormatMode, (mode: TimeFormatMode) => void] {
  const [mode, setModeState] = useState<TimeFormatMode>(() => getTimeFormatMode());

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleCustomChange = (evt: Event) => {
      const custom = evt as CustomEvent<TimeFormatMode>;
      const next = custom?.detail === '12h' ? '12h' : getTimeFormatMode();
      setModeState(next);
    };
    const handleStorageChange = (evt: StorageEvent) => {
      if (!evt.key || evt.key === TIME_FORMAT_STORAGE_KEY) {
        setModeState(getTimeFormatMode());
      }
    };
    window.addEventListener(TIME_FORMAT_CHANGE_EVENT, handleCustomChange);
    window.addEventListener('storage', handleStorageChange);
    return () => {
      window.removeEventListener(TIME_FORMAT_CHANGE_EVENT, handleCustomChange);
      window.removeEventListener('storage', handleStorageChange);
    };
  }, []);

  const updateMode = (nextMode: TimeFormatMode) => {
    setTimeFormatMode(nextMode);
    setModeState(nextMode === '12h' ? '12h' : '24h');
  };

  return [mode, updateMode];
}

interface ParsedDateParts {
  day: number;
  month: number;
  year: number;
  hour?: number;
  minute?: number;
}

function coerceTimestampLikeToDate(input: unknown): Date | null {
  if (input instanceof Date) {
    return Number.isFinite(input.getTime()) ? input : null;
  }
  if (typeof input === 'number') {
    if (!Number.isFinite(input) || input <= 0) return null;
    // Handle unix seconds vs milliseconds defensively
    const ms = input < 1e11 ? input * 1000 : input;
    const d = new Date(ms);
    return Number.isFinite(d.getTime()) ? d : null;
  }
  if (input && typeof input === 'object') {
    const obj = input as {
      toDate?: () => unknown;
      seconds?: unknown;
      _seconds?: unknown;
    };
    if (typeof obj.toDate === 'function') {
      try {
        const d = obj.toDate();
        if (d instanceof Date && Number.isFinite(d.getTime())) {
          return d;
        }
      } catch {
        // Ignore malformed Timestamp
      }
    }
    const secs =
      typeof obj.seconds === 'number'
        ? obj.seconds
        : typeof obj._seconds === 'number'
        ? obj._seconds
        : NaN;
    if (Number.isFinite(secs)) {
      const d = new Date(secs * 1000);
      return Number.isFinite(d.getTime()) ? d : null;
    }
  }
  return null;
}

function extractMoroccoPartsFromDate(dateObj: Date): ParsedDateParts | null {
  if (!Number.isFinite(dateObj.getTime())) return null;
  try {
    if (typeof Intl !== 'undefined' && typeof Intl.DateTimeFormat === 'function') {
      const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: SALON_TIMEZONE,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).formatToParts(dateObj);
      const y = Number(parts.find((p) => p.type === 'year')?.value);
      const m = Number(parts.find((p) => p.type === 'month')?.value);
      const d = Number(parts.find((p) => p.type === 'day')?.value);
      let hh = Number(parts.find((p) => p.type === 'hour')?.value);
      const mm = Number(parts.find((p) => p.type === 'minute')?.value);
      if (hh === 24) hh = 0;
      if (
        Number.isFinite(y) &&
        Number.isFinite(m) &&
        Number.isFinite(d) &&
        Number.isFinite(hh) &&
        Number.isFinite(mm)
      ) {
        return { day: d, month: m, year: y, hour: hh, minute: mm };
      }
    }
  } catch {
    // Fallback below if browser ICU lacks Africa/Casablanca
  }
  const moroccoFallback = new Date(dateObj.getTime() + 60 * 60 * 1000);
  return {
    day: moroccoFallback.getUTCDate(),
    month: moroccoFallback.getUTCMonth() + 1,
    year: moroccoFallback.getUTCFullYear(),
    hour: moroccoFallback.getUTCHours(),
    minute: moroccoFallback.getUTCMinutes(),
  };
}

function parseTimeOnlyString(raw: string): { hour: number; minute: number } | null {
  const s = raw.trim();
  if (!s) return null;

  // Match "hh:mm AM/PM" or "hh:mm:ss AM/PM"
  const ampmMatch = s.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)$/i);
  if (ampmMatch) {
    let hour = Number(ampmMatch[1]);
    const minute = Number(ampmMatch[2]);
    const period = ampmMatch[3].toUpperCase();
    if (hour >= 1 && hour <= 12 && minute >= 0 && minute <= 59) {
      if (period === 'AM') {
        if (hour === 12) hour = 0;
      } else if (hour !== 12) {
        hour += 12;
      }
      return { hour, minute };
    }
  }

  // Match "HH:mm" or "HH:mm:ss"
  const hmMatch = s.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (hmMatch) {
    const hour = Number(hmMatch[1]);
    const minute = Number(hmMatch[2]);
    if (hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59) {
      return { hour, minute };
    }
  }

  return null;
}

function parseDateTimeInput(input: unknown): ParsedDateParts | null {
  if (input === null || input === undefined || input === '') return null;

  const objDate = coerceTimestampLikeToDate(input);
  if (objDate) {
    return extractMoroccoPartsFromDate(objDate);
  }

  if (typeof input === 'string') {
    const s = input.trim();
    if (!s) return null;

    // 1) Pure date string: YYYY-MM-DD (avoid timezone off-by-one shift)
    const ymdOnly = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (ymdOnly) {
      const year = Number(ymdOnly[1]);
      const month = Number(ymdOnly[2]);
      const day = Number(ymdOnly[3]);
      if (year >= 1900 && month >= 1 && month <= 12 && day >= 1 && day <= 31) {
        return { day, month, year };
      }
    }

    // 2) Already formatted DD/MM/YYYY (optionally with " - HH:mm" or " - hh:mm AM/PM")
    const dmyWithTime = s.match(
      /^(\d{2})\/(\d{2})\/(\d{4})(?:\s*[-·•]\s*(.+))?$/
    );
    if (dmyWithTime) {
      const day = Number(dmyWithTime[1]);
      const month = Number(dmyWithTime[2]);
      const year = Number(dmyWithTime[3]);
      const parsedTime = dmyWithTime[4] ? parseTimeOnlyString(dmyWithTime[4]) : null;
      return {
        day,
        month,
        year,
        ...(parsedTime ? { hour: parsedTime.hour, minute: parsedTime.minute } : {}),
      };
    }

    // 3) Local naive date-time without timezone suffix: YYYY-MM-DD[T ]HH:mm(:ss)?
    const localYmdHm = s.match(
      /^(\d{4})-(\d{1,2})-(\d{1,2})[T\s](\d{1,2}):(\d{2})(?::\d{2})?$/
    );
    if (localYmdHm) {
      const year = Number(localYmdHm[1]);
      const month = Number(localYmdHm[2]);
      const day = Number(localYmdHm[3]);
      const hour = Number(localYmdHm[4]);
      const minute = Number(localYmdHm[5]);
      if (
        year >= 1900 &&
        month >= 1 &&
        month <= 12 &&
        day >= 1 &&
        day <= 31 &&
        hour >= 0 &&
        hour <= 23 &&
        minute >= 0 &&
        minute <= 59
      ) {
        return { day, month, year, hour, minute };
      }
    }

    // 4) Full ISO string / RFC date string with Z or offset
    const parsed = new Date(s);
    if (Number.isFinite(parsed.getTime())) {
      return extractMoroccoPartsFromDate(parsed);
    }
  }

  return null;
}

function formatHourMinute(hour: number, minute: number, mode: TimeFormatMode): string {
  if (mode === '12h') {
    const period = hour >= 12 ? 'PM' : 'AM';
    const hour12 = hour % 12 === 0 ? 12 : hour % 12;
    return `${pad2(hour12)}:${pad2(minute)} ${period}`;
  }
  return `${pad2(hour)}:${pad2(minute)}`;
}

/**
 * Formats a date input strictly as DD/MM/YYYY (example: 20/12/2026).
 * Safe on YYYY-MM-DD, ISO strings, Firestore Timestamps, Date objects, and numbers.
 */
export function formatDateDMY(input: unknown): string {
  if (input === null || input === undefined || input === '') return '';
  if (typeof input === 'string') {
    const trimmed = input.trim();
    // Preserve YYYY-MM short month labels or non-date strings gracefully if not full date
    const ymOnly = trimmed.match(/^(\d{4})-(\d{2})$/);
    if (ymOnly) {
      return `${ymOnly[2]}/${ymOnly[1]}`;
    }
  }
  const parts = parseDateTimeInput(input);
  if (!parts) {
    return typeof input === 'string' ? input.trim() : '';
  }
  return `${pad2(parts.day)}/${pad2(parts.month)}/${parts.year}`;
}

/**
 * Formats a time or timestamp input according to the selected or persisted mode:
 * - '24h' (default): HH:mm (example: 23:37)
 * - '12h': hh:mm AM/PM (example: 11:37 PM)
 */
export function formatTimeHM(input: unknown, mode?: TimeFormatMode): string {
  if (input === null || input === undefined || input === '') return '';
  const activeMode = mode ?? getTimeFormatMode();

  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (!trimmed) return '';
    if (trimmed.toUpperCase() === 'FLEXIBLE') return trimmed;
    const timeOnly = parseTimeOnlyString(trimmed);
    if (timeOnly) {
      return formatHourMinute(timeOnly.hour, timeOnly.minute, activeMode);
    }
  }

  const parts = parseDateTimeInput(input);
  if (!parts || typeof parts.hour !== 'number' || typeof parts.minute !== 'number') {
    return typeof input === 'string' ? input.trim() : '';
  }
  return formatHourMinute(parts.hour, parts.minute, activeMode);
}

/**
 * Formats a date & time input as:
 * - '24h' (default): DD/MM/YYYY - HH:mm (example: 20/12/2026 - 23:37)
 * - '12h': DD/MM/YYYY - hh:mm AM/PM (example: 20/12/2026 - 11:37 PM)
 */
export function formatDateTimeDMY(input: unknown, mode?: TimeFormatMode): string {
  if (input === null || input === undefined || input === '') return '';
  const activeMode = mode ?? getTimeFormatMode();
  const parts = parseDateTimeInput(input);
  if (!parts) {
    return typeof input === 'string' ? input.trim() : '';
  }
  const datePart = `${pad2(parts.day)}/${pad2(parts.month)}/${parts.year}`;
  if (typeof parts.hour === 'number' && typeof parts.minute === 'number') {
    return `${datePart} - ${formatHourMinute(parts.hour, parts.minute, activeMode)}`;
  }
  return datePart;
}

/**
 * Convenience helper for pairing a separate date value (e.g. booking.date)
 * and time slot string (e.g. booking.timeSlot) for display/print.
 */
export function formatDateSlotDMY(
  dateInput: unknown,
  timeInput: unknown,
  mode?: TimeFormatMode
): string {
  const activeMode = mode ?? getTimeFormatMode();
  const dateStr = formatDateDMY(dateInput);
  const timeStr = formatTimeHM(timeInput, activeMode);
  if (dateStr && timeStr) return `${dateStr} - ${timeStr}`;
  return dateStr || timeStr;
}
