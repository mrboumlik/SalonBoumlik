import { useEffect, useState } from 'react';
import {
  collection,
  doc,
  getDocs,
  onSnapshot,
  setDoc,
} from 'firebase/firestore';
import {
  AppointmentBooking,
  BarberBreakRange,
  BarberScheduleConfig,
  SalonProfileSettings,
} from '../types';
import {
  db,
  extractFirestoreFailure,
  handleFirestoreError,
  isTransientFirestoreUnavailable,
  OperationType,
} from './firebase';
import {
  emitRealtimeSyncHint,
  registerRealtimeRefreshHandler,
  resetResilientRetry,
  scheduleResilientRetry,
} from './realtimeSync';
import {
  formatMoroccoCalendarDate,
  formatMoroccoClockTime,
  getTrustedNowDate,
} from './trustedTime';

const BARBER_SCHEDULES_COLLECTION = 'barber_schedules';

export const DEFAULT_BOOKING_HORIZON_DAYS = 5;
export const MIN_BOOKING_HORIZON_DAYS = 1;
export const MAX_BOOKING_HORIZON_DAYS = 60;

// Standard default 1-hour slots (freely customizable per barber/weekday/date)
export const STANDARD_DAY_SLOTS = [
  '11:00',
  '12:00',
  '16:00',
  '17:00',
  '18:00',
  '19:00',
  '20:00',
  '21:00',
];

export const FRIDAY_DAY_SLOTS = [
  '15:00',
  '16:00',
  '17:00',
  '18:00',
  '19:00',
  '20:00',
  '21:00',
];

export const ALL_SALON_CONFIGURABLE_HOURS = [
  '00:00',
  '01:00',
  '02:00',
  '03:00',
  '04:00',
  '05:00',
  '06:00',
  '07:00',
  '08:00',
  '09:00',
  '10:00',
  '11:00',
  '12:00',
  '13:00',
  '14:00',
  '15:00',
  '16:00',
  '17:00',
  '18:00',
  '19:00',
  '20:00',
  '21:00',
  '22:00',
  '23:00',
];

export function clampBookingHorizonDays(
  value: unknown,
  fallback = DEFAULT_BOOKING_HORIZON_DAYS
): number {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return fallback;
  return Math.max(MIN_BOOKING_HORIZON_DAYS, Math.min(MAX_BOOKING_HORIZON_DAYS, Math.round(num)));
}

export function resolveEffectiveBookingHorizonDays(
  salonSettings?: Pick<SalonProfileSettings, 'bookingHorizonDays'> | null,
  barberSchedule?: Pick<BarberScheduleConfig, 'bookingHorizonDays'> | null
): number {
  if (
    barberSchedule?.bookingHorizonDays !== undefined &&
    Number(barberSchedule.bookingHorizonDays) >= MIN_BOOKING_HORIZON_DAYS
  ) {
    return clampBookingHorizonDays(barberSchedule.bookingHorizonDays);
  }
  if (
    salonSettings?.bookingHorizonDays !== undefined &&
    Number(salonSettings.bookingHorizonDays) >= MIN_BOOKING_HORIZON_DAYS
  ) {
    return clampBookingHorizonDays(salonSettings.bookingHorizonDays);
  }
  return DEFAULT_BOOKING_HORIZON_DAYS;
}

export function addDaysYmd(baseYmd: string, days: number): string {
  const parts = String(baseYmd || '').split('-').map(Number);
  const dt =
    parts.length === 3 && parts.every((n) => Number.isFinite(n))
      ? new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0)
      : new Date();
  dt.setDate(dt.getDate() + days);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getMaxBookingDateStr(todayStr: string, horizonDays: number): string {
  return addDaysYmd(todayStr, clampBookingHorizonDays(horizonDays));
}

export function isDateWithinBookingHorizon(
  dateStr: string,
  todayStr: string,
  horizonDays: number
): boolean {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const maxDate = getMaxBookingDateStr(todayStr, horizonDays);
  return dateStr >= todayStr && dateStr <= maxDate;
}

export function parseDateWeekday(dateStr: string): number {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return getTrustedNowDate().getDay();
  }
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0).getDay();
}

export function parseSlotMinutes(hhmm: string): number {
  const clean = (hhmm || '').trim();
  const match = clean.match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return -1;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h < 0 || h > 23 || m < 0 || m > 59) return -1;
  return h * 60 + m;
}

function normalizeHourList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const valid = raw
    .map((item) => String(item || '').trim())
    .filter((s) => {
      const mins = parseSlotMinutes(s);
      return mins >= 0;
    })
    .map((s) => {
      const mins = parseSlotMinutes(s);
      return `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
    });
  return Array.from(new Set(valid))
    .sort((a, b) => parseSlotMinutes(a) - parseSlotMinutes(b))
    .slice(0, 24);
}

function sanitizeCustomHoursMap(
  raw: unknown,
  keyRegex: RegExp,
  maxEntries: number
): Record<string, string[]> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const result: Record<string, string[]> = {};
  Object.entries(raw as Record<string, unknown>).forEach(([key, val]) => {
    const cleanKey = String(key || '').trim();
    if (!keyRegex.test(cleanKey)) return;
    if (!Array.isArray(val)) return;
    if (Object.keys(result).length >= maxEntries) return;
    result[cleanKey] = normalizeHourList(val);
  });
  return Object.keys(result).length > 0 ? result : undefined;
}

/**
 * Default & Custom Working Hours (unrestricted — Monday has standard working slots
 * unless configured off or customized per weekday/date in the barber schedule).
 */
export function getSalonSlotsForDate(
  dateStr: string,
  schedule?: Pick<BarberScheduleConfig, 'customWeekdayHours' | 'customDateHours'>
): string[] {
  if (
    schedule?.customDateHours &&
    Object.prototype.hasOwnProperty.call(schedule.customDateHours, dateStr)
  ) {
    return [...(schedule.customDateHours[dateStr] || [])];
  }
  const day = parseDateWeekday(dateStr);
  const weekdayKey = String(day);
  if (
    schedule?.customWeekdayHours &&
    Object.prototype.hasOwnProperty.call(schedule.customWeekdayHours, weekdayKey)
  ) {
    return [...(schedule.customWeekdayHours[weekdayKey] || [])];
  }
  if (day === 5) return [...FRIDAY_DAY_SLOTS];
  return [...STANDARD_DAY_SLOTS];
}

export function getDefaultBarberSchedule(barberId: string): BarberScheduleConfig {
  return {
    id: barberId,
    barberId,
    offWeekdays: [1],
    offDates: [],
    breakSlots: [],
    breakRanges: [],
    dateSlotBlocks: [],
    dateSlotBreaks: [],
    updatedAt: '',
  };
}

function sanitizeBreakRanges(raw: unknown): BarberBreakRange[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(0, 20)
    .map((item, idx) => {
      if (!item || typeof item !== 'object') return null;
      const r = item as Partial<BarberBreakRange>;
      const start = String(r.start || '').trim().slice(0, 8);
      const end = String(r.end || '').trim().slice(0, 8);
      const sMin = parseSlotMinutes(start);
      const eMin = parseSlotMinutes(end);
      if (sMin < 0 || eMin <= sMin) return null;
      return {
        id: String(r.id || `br-${idx + 1}`)
          .replace(/[^a-zA-Z0-9_-]/g, '-')
          .slice(0, 48),
        start: `${String(Math.floor(sMin / 60)).padStart(2, '0')}:${String(sMin % 60).padStart(2, '0')}`,
        end: `${String(Math.floor(eMin / 60)).padStart(2, '0')}:${String(eMin % 60).padStart(2, '0')}`,
      };
    })
    .filter((r): r is BarberBreakRange => r !== null);
}

export function isTimeSlotInBreakRanges(
  slotTime: string,
  breakRanges: BarberBreakRange[] = []
): boolean {
  const slotMin = parseSlotMinutes(slotTime);
  if (slotMin < 0 || breakRanges.length === 0) return false;
  const slotEnd = slotMin + 60;
  return breakRanges.some((r) => {
    const rStart = parseSlotMinutes(r.start);
    const rEnd = parseSlotMinutes(r.end);
    return rStart >= 0 && rEnd > rStart && rStart < slotEnd && rEnd > slotMin;
  });
}

let cachedSchedules: Record<string, BarberScheduleConfig> = {};
let hasHydratedSchedules = false;
const scheduleListeners = new Set<(map: Record<string, BarberScheduleConfig>) => void>();
let activeScheduleUnsubscribe: (() => void) | null = null;
let schedulesRefreshUnsub: (() => void) | null = null;

function commitSchedulesCache(
  next: Record<string, BarberScheduleConfig>,
  broadcastHint = false
): void {
  cachedSchedules = next;
  hasHydratedSchedules = true;
  scheduleListeners.forEach((cb) => {
    try {
      cb(cachedSchedules);
    } catch (err) {
      console.warn('Barber schedules listener callback error:', err);
    }
  });
  if (broadcastHint) {
    emitRealtimeSyncHint('schedules');
  }
}

function parseScheduleDocs(
  docs: { id: string; data: () => unknown }[]
): Record<string, BarberScheduleConfig> {
  const next: Record<string, BarberScheduleConfig> = {};
  docs.forEach((docSnap) => {
    const raw = docSnap.data() as Partial<BarberScheduleConfig>;
    const id = raw.barberId || raw.id || docSnap.id;
    const parsedHorizon = Number(raw.bookingHorizonDays);
    next[id] = {
      id,
      barberId: id,
      offWeekdays: Array.isArray(raw.offWeekdays) ? raw.offWeekdays : [1],
      offDates: Array.isArray(raw.offDates) ? raw.offDates : [],
      breakSlots: Array.isArray(raw.breakSlots) ? raw.breakSlots : [],
      breakRanges: sanitizeBreakRanges(raw.breakRanges),
      dateSlotBlocks: Array.isArray(raw.dateSlotBlocks) ? raw.dateSlotBlocks : [],
      dateSlotBreaks: Array.isArray(raw.dateSlotBreaks) ? raw.dateSlotBreaks : [],
      customWeekdayHours: sanitizeCustomHoursMap(raw.customWeekdayHours, /^[0-6]$/, 7),
      customDateHours: sanitizeCustomHoursMap(raw.customDateHours, /^\d{4}-\d{2}-\d{2}$/, 60),
      bookingHorizonDays:
        Number.isFinite(parsedHorizon) && parsedHorizon >= MIN_BOOKING_HORIZON_DAYS
          ? clampBookingHorizonDays(parsedHorizon)
          : undefined,
      updatedAt: raw.updatedAt || '',
    };
  });
  return next;
}

function ensureSchedulesListener() {
  if (!schedulesRefreshUnsub) {
    schedulesRefreshUnsub = registerRealtimeRefreshHandler(
      'barber_schedules',
      'schedules',
      async () => {
        if (scheduleListeners.size === 0) return;
        if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
        ensureSchedulesListener();
        try {
          const snap = await getDocs(collection(db, BARBER_SCHEDULES_COLLECTION));
          commitSchedulesCache(parseScheduleDocs(snap.docs));
        } catch (err) {
          const diag = extractFirestoreFailure(err, 'getDocs', BARBER_SCHEDULES_COLLECTION);
          if (isTransientFirestoreUnavailable(diag)) {
            console.warn('[BarberSchedules] Wake refresh deferred (offline/unavailable):', diag);
          } else {
            console.error('[BarberSchedules] Wake refresh failed:', diag);
          }
        }
      }
    );
  }
  if (activeScheduleUnsubscribe) return;

  activeScheduleUnsubscribe = onSnapshot(
    collection(db, BARBER_SCHEDULES_COLLECTION),
    (snapshot) => {
      resetResilientRetry('barber_schedules');
      commitSchedulesCache(parseScheduleDocs(snapshot.docs));
    },
    (error) => {
      const diag = extractFirestoreFailure(error, 'onSnapshot', BARBER_SCHEDULES_COLLECTION);
      if (isTransientFirestoreUnavailable(diag)) {
        console.warn('[BarberSchedules] Firestore listener temporarily unavailable:', diag);
      } else {
        console.error('[BarberSchedules] Firestore listener failed:', diag);
      }
      if (activeScheduleUnsubscribe) {
        try {
          activeScheduleUnsubscribe();
        } catch {
          // Ignore
        }
        activeScheduleUnsubscribe = null;
      }
      scheduleResilientRetry(
        'barber_schedules',
        () => scheduleListeners.size > 0,
        () => ensureSchedulesListener(),
        error
      );
    }
  );
}

export function subscribeToBarberSchedules(
  onData: (map: Record<string, BarberScheduleConfig>) => void
): () => void {
  scheduleListeners.add(onData);
  ensureSchedulesListener();
  if (hasHydratedSchedules) {
    onData(cachedSchedules);
  }
  return () => {
    scheduleListeners.delete(onData);
    if (scheduleListeners.size === 0) {
      resetResilientRetry('barber_schedules');
      if (activeScheduleUnsubscribe) {
        activeScheduleUnsubscribe();
        activeScheduleUnsubscribe = null;
      }
      if (schedulesRefreshUnsub) {
        schedulesRefreshUnsub();
        schedulesRefreshUnsub = null;
      }
      hasHydratedSchedules = false;
    }
  };
}

export function useBarberSchedules(): Record<string, BarberScheduleConfig> {
  const [schedules, setSchedules] = useState<Record<string, BarberScheduleConfig>>(cachedSchedules);

  useEffect(() => {
    const unsub = subscribeToBarberSchedules((data) => {
      setSchedules({ ...data });
    });
    return () => unsub();
  }, []);

  return schedules;
}

export async function saveBarberSchedule(
  config: Omit<BarberScheduleConfig, 'updatedAt'>
): Promise<BarberScheduleConfig> {
  const cleanId = config.barberId.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 64);
  if (cleanId.length < 3) {
    throw new Error(`Invalid barberId "${config.barberId}" (must be at least 3 chars)`);
  }
  const path = `${BARBER_SCHEDULES_COLLECTION}/${cleanId}`;

  const cleanDateSlotBreaks = Array.isArray(config.dateSlotBreaks)
    ? Array.from(
        new Set(config.dateSlotBreaks.map((s) => s.trim().slice(0, 32)).filter(Boolean))
      ).slice(0, 100)
    : undefined;
  const cleanWeekdayHours = sanitizeCustomHoursMap(config.customWeekdayHours, /^[0-6]$/, 7);
  const cleanDateHours = sanitizeCustomHoursMap(config.customDateHours, /^\d{4}-\d{2}-\d{2}$/, 60);
  const parsedHorizon = Number(config.bookingHorizonDays);

  const payload: BarberScheduleConfig = JSON.parse(
    JSON.stringify({
      id: cleanId,
      barberId: cleanId,
      offWeekdays: Array.from(new Set(config.offWeekdays.filter((d) => d >= 0 && d <= 6))).slice(0, 7),
      offDates: Array.from(new Set(config.offDates.map((d) => d.trim().slice(0, 20)).filter(Boolean))).slice(0, 60),
      breakSlots: Array.from(new Set(config.breakSlots.map((s) => s.trim().slice(0, 16)).filter(Boolean))).slice(0, 20),
      breakRanges: sanitizeBreakRanges(config.breakRanges),
      dateSlotBlocks: Array.from(new Set(config.dateSlotBlocks.map((s) => s.trim().slice(0, 32)).filter(Boolean))).slice(0, 100),
      ...(cleanDateSlotBreaks && cleanDateSlotBreaks.length > 0
        ? { dateSlotBreaks: cleanDateSlotBreaks }
        : {}),
      ...(cleanWeekdayHours ? { customWeekdayHours: cleanWeekdayHours } : {}),
      ...(cleanDateHours ? { customDateHours: cleanDateHours } : {}),
      ...(Number.isFinite(parsedHorizon) && parsedHorizon >= MIN_BOOKING_HORIZON_DAYS
        ? { bookingHorizonDays: clampBookingHorizonDays(parsedHorizon) }
        : {}),
      updatedAt: new Date().toISOString().slice(0, 64),
    })
  );

  try {
    await setDoc(doc(db, BARBER_SCHEDULES_COLLECTION, cleanId), payload);
    commitSchedulesCache({ ...cachedSchedules, [cleanId]: payload }, true);
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export interface EvaluatedSlot {
  time: string;
  available: boolean;
  reason?: 'booked' | 'break' | 'blocked';
}

export interface DayAvailabilitySummary {
  weekday: number;
  isSalonClosedDay: boolean;
  isBarberOffDay: boolean;
  isPastDay?: boolean;
  baseSlots: string[];
  slots: EvaluatedSlot[];
  availableSlots: string[];
  isFullyBooked: boolean;
}

export function getLocalTodayString(refDate = getTrustedNowDate()): string {
  const formatted = formatMoroccoCalendarDate(refDate);
  if (formatted) return formatted;
  const yyyy = refDate.getFullYear();
  const mm = String(refDate.getMonth() + 1).padStart(2, '0');
  const dd = String(refDate.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function getMoroccoNowMinutes(refDate = getTrustedNowDate()): number {
  const hhmm = formatMoroccoClockTime(refDate);
  const parts = hhmm.split(':');
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (Number.isFinite(h) && Number.isFinite(m) && h >= 0 && h <= 23 && m >= 0 && m <= 59) {
    return h * 60 + m;
  }
  return refDate.getHours() * 60 + refDate.getMinutes();
}

export function evaluateBarberDayAvailability(
  barberId: string,
  dateStr: string,
  schedulesMap: Record<string, BarberScheduleConfig>,
  bookings: AppointmentBooking[],
  candidateDurationMinutes = 30
): DayAvailabilitySummary {
  const weekday = parseDateWeekday(dateStr);
  const now = getTrustedNowDate();
  const todayLocalStr = getLocalTodayString(now);

  // Never surface past calendar days or past slots
  if (dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr) && dateStr < todayLocalStr) {
    return {
      weekday,
      isSalonClosedDay: false,
      isBarberOffDay: false,
      isPastDay: true,
      baseSlots: [],
      slots: [],
      availableSlots: [],
      isFullyBooked: true,
    };
  }

  const schedule = schedulesMap[barberId] || getDefaultBarberSchedule(barberId);
  const baseSlots = getSalonSlotsForDate(dateStr, schedule);
  const isSalonClosedDay = baseSlots.length === 0;

  const isBarberOffDay =
    !isSalonClosedDay &&
    (schedule.offWeekdays.includes(weekday) || schedule.offDates.includes(dateStr));

  if (isSalonClosedDay || isBarberOffDay) {
    return {
      weekday,
      isSalonClosedDay,
      isBarberOffDay,
      isPastDay: false,
      baseSlots,
      slots: [],
      availableSlots: [],
      isFullyBooked: !isSalonClosedDay && isBarberOffDay,
    };
  }

  const isToday = dateStr === todayLocalStr;
  const nowMinutes = getMoroccoNowMinutes(now);

  // Exclude already elapsed slots on the current day
  const activeCandidateSlots = isToday
    ? baseSlots.filter((time) => parseSlotMinutes(time) > nowMinutes)
    : baseSlots;

  // Build occupied [startMin, endMin) intervals from existing non-cancelled bookings
  const bookingIntervals = bookings
    .filter(
      (b) =>
        b.date === dateStr &&
        b.barberId === barberId &&
        b.status !== 'flexible_pending' &&
        b.timeSlot.trim() !== 'FLEXIBLE' &&
        !['cancelled', 'rejected', 'no_show'].includes(b.status)
    )
    .map((b) => {
      const startMin = parseSlotMinutes(b.timeSlot);
      if (startMin < 0) return null;
      const dur = Math.max(60, Number(b.totalDurationMinutes) || 60);
      const spanHours = Math.max(1, Math.ceil(dur / 60));
      return {
        startMin,
        endMin: startMin + spanHours * 60,
      };
    })
    .filter((iv): iv is { startMin: number; endMin: number } => iv !== null);

  const breakSet = new Set(schedule.breakSlots);
  const breakRanges = sanitizeBreakRanges(schedule.breakRanges);
  const specificBreakSet = new Set(schedule.dateSlotBreaks || []);
  const specificBlockSet = new Set(schedule.dateSlotBlocks);
  const baseSlotMinutesSet = new Set(activeCandidateSlots.map(parseSlotMinutes));

  const getSingleSlotBlockReason = (
    slotMin: number,
    slotTime: string
  ): 'booked' | 'break' | 'blocked' | null => {
    const slotEnd = slotMin + 60;
    const hasBookingOverlap = bookingIntervals.some(
      (iv) => iv.startMin < slotEnd && iv.endMin > slotMin
    );
    if (hasBookingOverlap) return 'booked';
    if (breakSet.has(slotTime)) return 'break';
    if (specificBreakSet.has(`${dateStr}@${slotTime}`)) return 'break';
    if (
      breakRanges.some((r) => {
        const rStart = parseSlotMinutes(r.start);
        const rEnd = parseSlotMinutes(r.end);
        return rStart >= 0 && rEnd > rStart && rStart < slotEnd && rEnd > slotMin;
      })
    ) {
      return 'break';
    }
    if (specificBlockSet.has(`${dateStr}@${slotTime}`)) return 'blocked';
    return null;
  };

  const neededSlots = Math.max(1, Math.ceil((candidateDurationMinutes || 30) / 60));

  const slots: EvaluatedSlot[] = activeCandidateSlots.map((time) => {
    const startMin = parseSlotMinutes(time);
    const directReason = getSingleSlotBlockReason(startMin, time);
    if (directReason) {
      return { time, available: false, reason: directReason };
    }

    if (neededSlots > 1) {
      for (let k = 1; k < neededSlots; k++) {
        const nextMin = startMin + k * 60;
        const nextHourStr = `${String(Math.floor(nextMin / 60)).padStart(2, '0')}:00`;
        if (!baseSlotMinutesSet.has(nextMin)) {
          return { time, available: false, reason: 'booked' };
        }
        const nextReason = getSingleSlotBlockReason(nextMin, nextHourStr);
        if (nextReason) {
          return { time, available: false, reason: nextReason };
        }
      }
    }

    return { time, available: true };
  });

  const availableSlots = slots.filter((s) => s.available).map((s) => s.time);

  return {
    weekday,
    isSalonClosedDay: false,
    isBarberOffDay: false,
    isPastDay: false,
    baseSlots: activeCandidateSlots,
    slots,
    availableSlots,
    isFullyBooked: availableSlots.length === 0,
  };
}

/**
 * Finds today's date or the next open working date within the horizon
 * using live schedules and remaining future slots.
 */
export function getInitialBookingDate(
  horizonDays = DEFAULT_BOOKING_HORIZON_DAYS,
  schedulesMap: Record<string, BarberScheduleConfig> = cachedSchedules,
  bookings: AppointmentBooking[] = [],
  barberId?: string
): string {
  const todayStr = getLocalTodayString(getTrustedNowDate());
  const limit = clampBookingHorizonDays(horizonDays);
  const candidateBarberIds = barberId
    ? [barberId]
    : Object.keys(schedulesMap).length > 0
    ? Object.keys(schedulesMap)
    : ['hassan'];

  for (let offset = 0; offset <= limit; offset++) {
    const dStr = addDaysYmd(todayStr, offset);
    const anyOpen = candidateBarberIds.some((bId) => {
      const avail = evaluateBarberDayAvailability(bId, dStr, schedulesMap, bookings, 30);
      return !avail.isSalonClosedDay && !avail.isBarberOffDay && avail.availableSlots.length > 0;
    });
    if (anyOpen) return dStr;
  }

  return todayStr;
}

/**
 * Computes open future slots ranked closest to an optional preferred hour hint
 * for a given barber across the chosen date or next open working days.
 */
export function getRankedAvailableSlotsForBarber(
  barberId: string,
  preferredDate: string,
  preferredTimeHint: string | undefined,
  schedulesMap: Record<string, BarberScheduleConfig>,
  bookings: AppointmentBooking[],
  candidateDurationMinutes = 30,
  horizonDays = DEFAULT_BOOKING_HORIZON_DAYS
): { date: string; time: string; isSameDay: boolean }[] {
  const results: { date: string; time: string; isSameDay: boolean }[] = [];
  const parseMinutes = (hhmm?: string) => {
    if (!hhmm || !/^\d{1,2}:\d{2}$/.test(hhmm.trim())) return 16 * 60;
    const [h, m] = hhmm.trim().split(':').map(Number);
    return h * 60 + m;
  };
  const targetMin = parseMinutes(preferredTimeHint);

  const todayStr = getLocalTodayString(getTrustedNowDate());
  const startStr =
    preferredDate && /^\d{4}-\d{2}-\d{2}$/.test(preferredDate) && preferredDate >= todayStr
      ? preferredDate
      : todayStr;
  const maxOffset = Math.min(14, clampBookingHorizonDays(horizonDays));

  for (let offset = 0; offset <= maxOffset && results.length < 10; offset++) {
    const dStr = addDaysYmd(startStr, offset);
    if (!isDateWithinBookingHorizon(dStr, todayStr, Math.max(maxOffset, 60))) continue;

    const avail = evaluateBarberDayAvailability(
      barberId,
      dStr,
      schedulesMap,
      bookings,
      candidateDurationMinutes
    );
    if (avail.isSalonClosedDay || avail.isBarberOffDay || avail.availableSlots.length === 0) {
      continue;
    }

    const sortedSlots = [...avail.availableSlots].sort(
      (a, b) => Math.abs(parseMinutes(a) - targetMin) - Math.abs(parseMinutes(b) - targetMin)
    );
    sortedSlots.forEach((slot) => {
      if (results.length < 10) {
        results.push({ date: dStr, time: slot, isSameDay: dStr === preferredDate });
      }
    });
  }

  return results;
}
