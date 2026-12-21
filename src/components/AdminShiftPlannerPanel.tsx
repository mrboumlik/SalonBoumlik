import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CalendarCheck2,
  CalendarOff,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  RefreshCw,
  Repeat,
  Send,
  ShieldCheck,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  AppointmentBooking,
  BarberScheduleConfig,
  Language,
  ShiftRequest,
  ShiftRequestType,
  StaffRole,
} from '../types';
import { getMergedBarbers, useBarberProfiles } from '../utils/barberProfileStore';
import { useBarberRoster } from '../utils/barberRosterStore';
import {
  ALL_SALON_CONFIGURABLE_HOURS,
  addDaysYmd,
  evaluateBarberDayAvailability,
  getDefaultBarberSchedule,
  getInitialBookingDate,
  getMoroccoNowMinutes,
  getSalonSlotsForDate,
  parseSlotMinutes,
} from '../utils/barberScheduleStore';
import {
  approveShiftRequestAndSyncAvailability,
  createShiftRequest,
  deleteShiftRequest,
  rejectShiftRequest,
} from '../utils/shiftPlannerStore';
import { sendDualAlert } from '../utils/notifications';
import { useLanguage } from '../context/LanguageContext';
import { pickLang } from '../utils/i18n';
import { formatDateDMY, formatTimeHM, useTimeFormatMode } from '../utils/dateFormat';

interface AdminShiftPlannerPanelProps {
  requests: ShiftRequest[];
  schedules: Record<string, BarberScheduleConfig>;
  bookings: AppointmentBooking[];
  role: StaffRole;
  ownBarberId: string;
  reviewerName: string;
  todayStr: string;
}

const WEEKDAY_LABELS: Record<number, Record<Language, string>> = {
  0: { ar: 'الأحد', fr: 'Dim', amz: 'ⴰⵙⴰⵎⴰⵙ', en: 'Sun', es: 'Dom', zh: '周日', pt: 'Dom', de: 'So', hi: 'रवि' },
  1: { ar: 'الإثنين', fr: 'Lun', amz: 'ⴰⵢⵏⴰⵙ', en: 'Mon', es: 'Lun', zh: '周一', pt: 'Seg', de: 'Mo', hi: 'सोम' },
  2: { ar: 'الثلاثاء', fr: 'Mar', amz: 'ⴰⵙⵉⵏⴰⵙ', en: 'Tue', es: 'Mar', zh: '周二', pt: 'Ter', de: 'Di', hi: 'मंगल' },
  3: { ar: 'الأربعاء', fr: 'Mer', amz: 'ⴰⴽⵕⴰⵙ', en: 'Wed', es: 'Mié', zh: '周三', pt: 'Qua', de: 'Mi', hi: 'बुध' },
  4: { ar: 'الخميس', fr: 'Jeu', amz: 'ⴰⴽⵡⴰⵙ', en: 'Thu', es: 'Jue', zh: '周四', pt: 'Qui', de: 'Do', hi: 'गुरु' },
  5: { ar: 'الجمعة', fr: 'Ven', amz: 'ⴰⵙⵉⵎⵡⴰⵙ', en: 'Fri', es: 'Vie', zh: '周五', pt: 'Sex', de: 'Fr', hi: 'शुक्र' },
  6: { ar: 'السبت', fr: 'Sam', amz: 'ⴰⵙⵉⴹⵢⴰⵙ', en: 'Sat', es: 'Sáb', zh: '周六', pt: 'Sáb', de: 'Sa', hi: 'शनि' },
};

function getCalendarWeekDays(
  weekOffset: number,
  todayStr: string,
  schedule?: BarberScheduleConfig
) {
  const safeOffset = Math.max(0, weekOffset);
  return Array.from({ length: 7 }, (_, i) => {
    const dateStr = addDaysYmd(todayStr, safeOffset * 7 + i);
    const [yyyy, mm, dd] = dateStr.split('-').map(Number);
    const dt = new Date(yyyy, mm - 1, dd, 12, 0, 0);
    const weekday = dt.getDay();
    return {
      dateStr,
      shortDate: `${String(dd).padStart(2, '0')}/${String(mm).padStart(2, '0')}`,
      weekday,
      label: WEEKDAY_LABELS[weekday],
      salonSlots: getSalonSlotsForDate(dateStr, schedule),
    };
  });
}

function getRequestTypeMeta(type: ShiftRequestType, lang: Language): {
  label: string;
  tone: string;
} {
  switch (type) {
    case 'day_off':
      return {
        label: pickLang(lang, {
          ar: 'إجازة يوم كامل (حجب)',
          fr: 'Journée de congé (bloquer)',
          amz: 'ⴰⵙⵙ ⵏ ⵓⵙⵓⵏⴼⵓ',
          en: 'Full Day Off (Block)',
          es: 'Día libre (bloquear)',
          zh: '全天休假（锁定）',
          pt: 'Dia de folga completo (bloquear)',
          de: 'Ganzer Tag frei (sperren)',
          hi: 'पूरा दिन अवकाश (ब्लॉक)',
        }),
        tone: 'text-red-700 dark:text-red-300',
      };
    case 'day_open':
      return {
        label: pickLang(lang, {
          ar: 'إتاحة يوم عمل (فتح)',
          fr: 'Ouvrir journée de travail',
          amz: 'ⵕⵥⵎ ⴰⵙⵙ ⵏ ⵜⵡⵓⵔⵉ',
          en: 'Open Work Day',
          es: 'Abrir día laboral',
          zh: '开放工作日',
          pt: 'Abrir dia de trabalho',
          de: 'Arbeitstag öffnen',
          hi: 'कार्य दिवस खोलें',
        }),
        tone: 'text-emerald-700 dark:text-emerald-300',
      };
    case 'slot_block':
      return {
        label: pickLang(lang, {
          ar: 'حجب ساعات محددة',
          fr: 'Bloquer des créneaux',
          amz: 'ⵇⵇⵏ ⵜⵉⵙⵔⴰⴳⵉⵏ',
          en: 'Block Specific Hours',
          es: 'Bloquear horas',
          zh: '锁定指定时段',
          pt: 'Bloquear horários específicos',
          de: 'Bestimmte Zeiten sperren',
          hi: 'विशिष्ट घंटे ब्लॉक करें',
        }),
        tone: 'text-amber-700 dark:text-amber-300',
      };
    case 'slot_open':
      return {
        label: pickLang(lang, {
          ar: 'إعادة فتح ساعات',
          fr: 'Rouvrir des créneaux',
          amz: 'ⵕⵥⵎ ⵜⵉⵙⵔⴰⴳⵉⵏ',
          en: 'Reopen Hours',
          es: 'Reabrir horas',
          zh: '重新开放时段',
          pt: 'Reabrir horários',
          de: 'Zeiten wieder öffnen',
          hi: 'घंटे फिर से खोलें',
        }),
        tone: 'text-emerald-700 dark:text-emerald-300',
      };
    case 'shift_swap':
      return {
        label: pickLang(lang, {
          ar: 'تبديل مناوبة مع زميل',
          fr: 'Échange de créneau avec collègue',
          amz: 'ⴰⵙⵏⴼⵍ ⵏ ⵜⵡⵓⵔⵉ ⴷ ⵓⵎⴷⴷⴰⴽⴽʷⵍ',
          en: 'Shift Swap with Colleague',
          es: 'Cambio de turno con colega',
          zh: '与同事换班',
          pt: 'Troca de turno com colega',
          de: 'Schichttausch mit Kollege',
          hi: 'सहकर्मी के साथ शिफ्ट बदलें',
        }),
        tone: 'text-blue-700 dark:text-blue-300',
      };
  }
}

export const AdminShiftPlannerPanel: React.FC<AdminShiftPlannerPanelProps> = ({
  requests,
  schedules,
  bookings,
  role,
  ownBarberId,
  reviewerName,
  todayStr,
}) => {
  const { lang } = useLanguage();
  useTimeFormatMode();
  const roster = useBarberRoster();
  const profilesMap = useBarberProfiles();
  const mergedBarbers = useMemo(
    () => getMergedBarbers(profilesMap, roster),
    [profilesMap, roster]
  );
  const defaultRequesterId =
    role === 'barber' ? ownBarberId : mergedBarbers[1]?.id || mergedBarbers[0]?.id || 'hassan';

  const [barberId, setBarberId] = useState<string>(defaultRequesterId);
  const [weekOffset, setWeekOffset] = useState<number>(0);
  const [requestType, setRequestType] = useState<ShiftRequestType>('slot_block');
  const [targetDate, setTargetDate] = useState<string>(() => getInitialBookingDate());
  const [selectedSlots, setSelectedSlots] = useState<string[]>([]);
  const [swapWithBarberId, setSwapWithBarberId] = useState<string>(() => {
    const other = mergedBarbers.find((b) => b.id !== defaultRequesterId);
    return other?.id || mergedBarbers[0]?.id || 'hassan';
  });
  const [swapDate, setSwapDate] = useState<string>('');
  const [reason, setReason] = useState<string>('');
  const [showAllHoursInGrid, setShowAllHoursInGrid] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);

  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>(
    'all'
  );
  const [busyId, setBusyId] = useState<string | null>(null);
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});

  const effectiveBarberId = role === 'barber' ? ownBarberId : barberId;
  const requesterBarber =
    mergedBarbers.find((b) => b.id === effectiveBarberId) || mergedBarbers[0];
  const requesterBarberLabel = requesterBarber.name[lang] || requesterBarber.name.ar || requesterBarber.name.fr;
  const activeSchedule =
    schedules[effectiveBarberId] || getDefaultBarberSchedule(effectiveBarberId);
  const colleagueOptions = mergedBarbers.filter((b) => b.id !== effectiveBarberId);

  const nowMinutes = getMoroccoNowMinutes();
  const weekDays = useMemo(
    () => getCalendarWeekDays(weekOffset, todayStr, activeSchedule),
    [weekOffset, todayStr, activeSchedule]
  );
  const salonSlotsForTarget = useMemo(() => {
    const base =
      requestType === 'slot_open' || showAllHoursInGrid
        ? ALL_SALON_CONFIGURABLE_HOURS
        : getSalonSlotsForDate(targetDate, activeSchedule);
    if (targetDate !== todayStr) return base;
    return base.filter((slot) => parseSlotMinutes(slot) > nowMinutes);
  }, [targetDate, activeSchedule, todayStr, nowMinutes, requestType, showAllHoursInGrid]);
  const visibleCalendarHours = useMemo(
    () =>
      ALL_SALON_CONFIGURABLE_HOURS.filter((slot) => {
        const mins = parseSlotMinutes(slot);
        if (showAllHoursInGrid) {
          return weekDays.some((day) => !(day.dateStr === todayStr && mins <= nowMinutes));
        }
        return weekDays.some(
          (day) => day.salonSlots.includes(slot) && !(day.dateStr === todayStr && mins <= nowMinutes)
        );
      }),
    [weekDays, todayStr, nowMinutes, showAllHoursInGrid]
  );

  // Map active client bookings for the selected barber in the calendar grid
  const barberBookingsMap = useMemo(() => {
    const map = new Map<string, AppointmentBooking>();
    bookings.forEach((b) => {
      if (
        b.barberId === effectiveBarberId &&
        !['cancelled', 'rejected', 'no_show'].includes(b.status)
      ) {
        const effDate = b.rescheduledTo?.date || b.date;
        const effTime = (b.rescheduledTo?.time || b.timeSlot).trim();
        map.set(`${effDate}@${effTime}`, b);
      }
    });
    return map;
  }, [bookings, effectiveBarberId]);

  const pendingForCalendar = useMemo(
    () =>
      requests.filter(
        (r) => r.status === 'pending' && r.barberId === effectiveBarberId
      ),
    [requests, effectiveBarberId]
  );

  const visibleRequests = useMemo(() => {
    return requests.filter((req) => {
      if (role === 'barber') {
        const isMine =
          req.barberId === ownBarberId || req.swapWithBarberId === ownBarberId;
        if (!isMine) return false;
      }
      if (statusFilter !== 'all' && req.status !== statusFilter) return false;
      return true;
    });
  }, [requests, role, ownBarberId, statusFilter]);

  const pendingCount = useMemo(
    () =>
      requests.filter(
        (r) =>
          r.status === 'pending' &&
          (role === 'master' ||
            r.barberId === ownBarberId ||
            r.swapWithBarberId === ownBarberId)
      ).length,
    [requests, role, ownBarberId]
  );

  const approvedCount = useMemo(
    () =>
      requests.filter(
        (r) =>
          r.status === 'approved' &&
          (role === 'master' ||
            r.barberId === ownBarberId ||
            r.swapWithBarberId === ownBarberId)
      ).length,
    [requests, role, ownBarberId]
  );

  const handleSelectBarberForPlanner = (nextId: string) => {
    setBarberId(nextId);
    setSelectedSlots([]);
    if (swapWithBarberId === nextId) {
      const alt = mergedBarbers.find((b) => b.id !== nextId);
      if (alt) setSwapWithBarberId(alt.id);
    }
  };

  // Calendar Click: Toggle full-day off/open request into the staged form
  const handleCalendarDayClick = (dateStr: string, isCurrentlyBarberOff: boolean) => {
    setTargetDate(dateStr);
    setSelectedSlots([]);
    if (requestType !== 'shift_swap') {
      setRequestType(isCurrentlyBarberOff ? 'day_open' : 'day_off');
    }
  };

  // Calendar Click: Stage/toggle a specific slot change directly from the calendar grid
  const handleCalendarSlotClick = (
    dateStr: string,
    slot: string,
    isCurrentlyBlocked: boolean
  ) => {
    if (targetDate !== dateStr) {
      setTargetDate(dateStr);
      setSelectedSlots([slot]);
      if (requestType !== 'shift_swap') {
        setRequestType(isCurrentlyBlocked ? 'slot_open' : 'slot_block');
      }
      return;
    }

    setSelectedSlots((prev) => {
      const exists = prev.includes(slot);
      const next = exists ? prev.filter((s) => s !== slot) : [...prev, slot].sort();
      return next;
    });

    if (requestType !== 'shift_swap') {
      setRequestType(isCurrentlyBlocked ? 'slot_open' : 'slot_block');
    }
  };

  const handleToggleSlotPill = (slot: string) => {
    setSelectedSlots((prev) =>
      prev.includes(slot) ? prev.filter((s) => s !== slot) : [...prev, slot].sort()
    );
  };

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    if (!targetDate) {
      sendDualAlert(
        pickLang(lang, {
          ar: 'يرجى تحديد التاريخ في التقويم',
          fr: 'Veuillez sélectionner une date dans le calendrier',
          amz: 'ⵙⵜⵉ ⴰⵙⴰⴽⵓⴷ ⴳ ⵓⵙⵎⵍⵓⵙⵙⴰⵏ',
          en: 'Please select a date on the calendar',
          es: 'Por favor selecciona una fecha en el calendario',
          zh: '请在日历中选择日期',
          pt: 'Por favor selecione uma data no calendário',
          de: 'Bitte ein Datum im Kalender wählen',
          hi: 'कृपया कैलेंडर में एक तारीख चुनें',
        }),
        { type: 'warning', skipSound: true }
      );
      return;
    }

    if (targetDate < todayStr) {
      sendDualAlert(
        pickLang(lang, {
          ar: 'لا يمكن تحديد تاريخ في الماضي',
          fr: 'Impossible de sélectionner une date passée',
          amz: 'ⵓⵔ ⵉⵣⵎⵉⵔ ⴰⴷ ⵜⵙⵜⵉⴷ ⴰⵙⴰⴽⵓⴷ ⵉⵣⵔⵉⵏ',
          en: 'Cannot select a past date',
          es: 'No puedes elegir una fecha pasada',
          zh: '不能选择过去的日期',
          pt: 'Não é possível escolher uma data passada',
          de: 'Vergangenes Datum nicht wählbar',
          hi: 'बीती हुई तारीख नहीं चुनी जा सकती',
        }),
        { type: 'warning', skipSound: true }
      );
      return;
    }

    if (
      (requestType === 'slot_block' || requestType === 'slot_open') &&
      selectedSlots.length === 0
    ) {
      sendDualAlert(
        pickLang(lang, {
          ar: 'اختر ساعة واحدة على الأقل من التقويم',
          fr: 'Sélectionnez au moins un créneau',
          amz: 'ⵙⵜⵉ ⵜⴰⵙⵔⴰⴳⵜ ⵢⴰⵜ ⵖⵓⵔ ⵓⴷⵔⵓⵙ',
          en: 'Select at least one time slot',
          es: 'Selecciona al menos una hora',
          zh: '请至少选择一个时段',
          pt: 'Selecione pelo menos um horário',
          de: 'Mindestens ein Zeitfenster wählen',
          hi: 'कम से कम एक समय स्लॉट चुनें',
        }),
        {
          body: pickLang(lang, {
            ar: 'اضغط مباشرة على الساعات في التقويم أعلاه أو اخترها أدناه.',
            fr: 'Cliquez directement sur les créneaux ci-dessus ou ci-dessous.',
            amz: 'ⴰⴷⵔ ⵖⴼ ⵜⵙⵔⴰⴳⵉⵏ ⴰⴼⵍⵍⴰ ⵏⵖ ⵉⵣⴷⴰⵔ.',
            en: 'Click directly on the hours in the calendar above or pick below.',
            es: 'Haz clic en las horas del calendario superior o inferior.',
            zh: '请直接点击上方日历中的时间或从下方选择。',
            pt: 'Clique diretamente nos horários do calendário acima ou escolha abaixo.',
            de: 'Klicken Sie direkt auf die Zeiten im Kalender oben oder wählen Sie unten.',
            hi: 'ऊपर कैलेंडर में सीधे समय पर क्लिक करें या नीचे चुनें।',
          }),
          type: 'warning',
          skipSound: true,
        }
      );
      return;
    }

    if (
      requestType === 'shift_swap' &&
      (!swapWithBarberId || swapWithBarberId === effectiveBarberId)
    ) {
      sendDualAlert(
        pickLang(lang, {
          ar: 'اختر الحلاق البديل للتبديل',
          fr: 'Choisissez le barbier pour l’échange',
          amz: 'ⵙⵜⵉ ⴰⵎⵣⵣⴰⴳ ⵉ ⵓⵙⵏⴼⵍ',
          en: 'Select a colleague for the shift swap',
          es: 'Elige el barbero para el intercambio',
          zh: '请选择要换班的同事',
          pt: 'Selecione um colega para a troca de turno',
          de: 'Kollegen für den Schichttausch wählen',
          hi: 'शिफ्ट बदलने के लिए एक सहकर्मी चुनें',
        }),
        { type: 'warning', skipSound: true }
      );
      return;
    }

    setSubmitting(true);
    try {
      const swapPartner = mergedBarbers.find((b) => b.id === swapWithBarberId);
      await createShiftRequest({
        barberId: effectiveBarberId,
        barberName: requesterBarber.name.ar,
        requestType,
        targetDate,
        targetSlots:
          requestType === 'slot_block' ||
          requestType === 'slot_open' ||
          (requestType === 'shift_swap' && selectedSlots.length > 0)
            ? selectedSlots
            : undefined,
        swapWithBarberId: requestType === 'shift_swap' ? swapWithBarberId : undefined,
        swapWithBarberName:
          requestType === 'shift_swap' && swapPartner ? swapPartner.name.ar : undefined,
        swapDate: requestType === 'shift_swap' && swapDate ? swapDate : undefined,
        reason: reason.trim() || undefined,
      });

      setSelectedSlots([]);
      setSwapDate('');
      setReason('');
      sendDualAlert(
        pickLang(lang, {
          ar: 'تم إرسال طلب تغيير التوفر بنجاح ✓',
          fr: 'Demande de modification envoyée ✓',
          amz: 'ⵉⵜⵜⵓⵢⴰⵣⵏ ⵓⵙⵓⵜⵔ ✓',
          en: 'Availability request submitted ✓',
          es: 'Solicitud de disponibilidad enviada ✓',
          zh: '排班调整申请已提交 ✓',
          pt: 'Pedido de disponibilidade enviado ✓',
          de: 'Verfügbarkeitsanfrage gesendet ✓',
          hi: 'उपलब्धता अनुरोध भेजा गया ✓',
        }),
        {
          body:
            role === 'master'
              ? pickLang(lang, {
                  ar: 'تم تسجيل الطلب في قائمة المراجعة للاعتماد.',
                  fr: 'Enregistrée dans la file de validation.',
                  amz: 'ⵉⵜⵜⵓⵣⵎⵎⴻⵎ ⵓⵙⵓⵜⵔ.',
                  en: 'Recorded in the review queue for approval.',
                  es: 'Registrada en la cola de aprobación.',
                  zh: '已记录到待审批队列。',
                  pt: 'Registado na fila de aprovação.',
                  de: 'In der Genehmigungsliste eingetragen.',
                  hi: 'अनुमोदन के लिए समीक्षा कतार में दर्ज किया गया।',
                })
              : pickLang(lang, {
                  ar: 'سيراجع المشرف العام الطلب ويتم تحديث التوفر في صفحة الحجز فور الموافقة.',
                  fr: 'La direction examinera la demande ; le calendrier sera mis à jour dès approbation.',
                  amz: 'ⴰⴷ ⵜ ⵉⵥⵕ ⵓⵏⵎⵀⴰⵍ ⵉⵙⵎⴰⵢⵏⵓ ⴰⵙⵎⵍⵓⵙⵙⴰⵏ.',
                  en: 'Management will review it and booking availability will sync upon approval.',
                  es: 'La dirección la revisará y se sincronizará al aprobarse.',
                  zh: '管理员审核批准后，预约页面可预约时间将立即同步更新。',
                  pt: 'A gerência irá rever e a disponibilidade será sincronizada após aprovação.',
                  de: 'Die Leitung prüft den Antrag; nach Freigabe wird die Buchbarkeit synchronisiert.',
                  hi: 'प्रबंधन इसकी समीक्षा करेगा और मंजूरी मिलते ही बुकिंग उपलब्धता सिंक हो जाएगी।',
                }),
          type: 'success',
        }
      );
    } catch {
      sendDualAlert(
        pickLang(lang, {
          ar: 'تعذر إرسال الطلب',
          fr: 'Échec de l’envoi',
          amz: 'ⵓⵔ ⵉⵣⵎⵉⵔ ⴰⴷ ⵉⵜⵜⵓⵢⴰⵣⵏ',
          en: 'Failed to submit request',
          es: 'No se pudo enviar la solicitud',
          zh: '提交申请失败',
          pt: 'Falha ao enviar pedido',
          de: 'Anfrage konnte nicht gesendet werden',
          hi: 'अनुरोध भेजने में विफल',
        }),
        {
          body: pickLang(lang, {
            ar: 'تحقق من الاتصال وحاول مرة أخرى.',
            fr: 'Vérifiez votre connexion et réessayez.',
            amz: 'ⵙⵙⴼⵇⴷ ⴰⵣⴷⴰⵢ ⵏⵏⴽ.',
            en: 'Check your connection and try again.',
            es: 'Comprueba tu conexión e inténtalo de nuevo.',
            zh: '请检查网络连接并重试。',
            pt: 'Verifique a ligação e tente novamente.',
            de: 'Verbindung prüfen und erneut versuchen.',
            hi: 'अपना कनेक्शन जांचें और पुनः प्रयास करें।',
          }),
          type: 'warning',
          skipSound: true,
        }
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleApprove = async (req: ShiftRequest) => {
    if (role !== 'master') return;
    setBusyId(req.id);
    try {
      await approveShiftRequestAndSyncAvailability(
        req,
        schedules,
        reviewerName,
        reviewNotes[req.id]
      );
      sendDualAlert(
        pickLang(lang, {
          ar: 'تمت الموافقة ومزامنة توفر الحجز ✓',
          fr: 'Approuvé et synchronisé avec les réservations ✓',
          amz: 'ⵉⵜⵜⵓⵇⴱⵍ ⵉⵜⵜⵓⵙⵎⴰⵢⵏⵓ ✓',
          en: 'Approved and synced with booking availability ✓',
          es: 'Aprobado y sincronizado ✓',
          zh: '已批准并同步更新预约时段 ✓',
          pt: 'Aprovado e sincronizado com as reservas ✓',
          de: 'Genehmigt und mit Buchungszeiten synchronisiert ✓',
          hi: 'स्वीकृत और बुकिंग उपलब्धता के साथ सिंक किया गया ✓',
        }),
        {
          body: pickLang(lang, {
            ar: `تم تحديث جدول ${req.barberName}${req.swapWithBarberName ? ` و ${req.swapWithBarberName}` : ''} في نظام الحجز الرئيسي مباشرة.`,
            fr: `Planning de ${req.barberName}${req.swapWithBarberName ? ` et ${req.swapWithBarberName}` : ''} mis à jour en direct.`,
            amz: `ⵉⵜⵜⵓⵙⵎⴰⵢⵏⵓ ⵓⵙⵎⵍⵓⵙⵙⴰⵏ ⵏ ${req.barberName}.`,
            en: `Updated ${req.barberName}${req.swapWithBarberName ? ` & ${req.swapWithBarberName}` : ''} schedule live.`,
            es: `Horario de ${req.barberName} actualizado en vivo.`,
            zh: `已实时更新 ${req.barberName}${req.swapWithBarberName ? ` 与 ${req.swapWithBarberName}` : ''} 的排班。`,
            pt: `Horário de ${req.barberName}${req.swapWithBarberName ? ` e ${req.swapWithBarberName}` : ''} atualizado em direto.`,
            de: `Dienstplan von ${req.barberName}${req.swapWithBarberName ? ` & ${req.swapWithBarberName}` : ''} live aktualisiert.`,
            hi: `${req.barberName}${req.swapWithBarberName ? ` और ${req.swapWithBarberName}` : ''} का शेड्यूल लाइव अपडेट किया गया।`,
          }),
          type: 'success',
        }
      );
    } catch {
      sendDualAlert(
        pickLang(lang, { ar: 'تعذر اعتماد الطلب', fr: 'Échec de l’approbation', amz: 'ⴰⵣⴳⴰⵍ', en: 'Failed to approve request', es: 'Error al aprobar', zh: '批准失败', pt: 'Falha ao aprovar', de: 'Genehmigung fehlgeschlagen', hi: 'मंजूरी विफल' }),
        {
          body: pickLang(lang, {
            ar: 'حدث خطأ أثناء تحديث التوفر في قاعدة البيانات.',
            fr: 'Erreur lors de la mise à jour en base de données.',
            amz: 'ⵜⴰⵣⴳⴰⵍⵜ ⴳ ⵓⵙⵎⴰⵢⵏⵓ.',
            en: 'Database error while updating availability.',
            es: 'Error al actualizar la disponibilidad.',
            zh: '更新数据库排班时发生错误。',
            pt: 'Erro na base de dados ao atualizar disponibilidade.',
            de: 'Datenbankfehler beim Aktualisieren der Verfügbarkeit.',
            hi: 'उपलब्धता अपडेट करते समय डेटाबेस त्रुटि।',
          }),
          type: 'warning',
          skipSound: true,
        }
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleDeny = async (req: ShiftRequest) => {
    if (role !== 'master') return;
    setBusyId(req.id);
    try {
      await rejectShiftRequest(req.id, reviewerName, reviewNotes[req.id]);
      sendDualAlert(
        pickLang(lang, { ar: 'تم رفض الطلب', fr: 'Demande refusée', amz: 'ⵉⵜⵜⵓⵢⴰⴳⵉ ⵓⵙⵓⵜⵔ', en: 'Request rejected', es: 'Solicitud rechazada', zh: '已拒绝申请', pt: 'Pedido recusado', de: 'Anfrage abgelehnt', hi: 'अनुरोध अस्वीकार किया गया' }),
        {
          body: pickLang(lang, {
            ar: `لم يتغير جدول ${req.barberName}.`,
            fr: `Le planning de ${req.barberName} reste inchangé.`,
            amz: `ⵓⵔ ⵉⵏⴼⵍ ⵓⵙⵎⵍⵓⵙⵙⴰⵏ ⵏ ${req.barberName}.`,
            en: `${req.barberName} schedule unchanged.`,
            es: `El horario de ${req.barberName} no ha cambiado.`,
            zh: `${req.barberName} 的排班保持不变。`,
            pt: `O horário de ${req.barberName} permanece inalterado.`,
            de: `Dienstplan von ${req.barberName} unverändert.`,
            hi: `${req.barberName} का शेड्यूल अपरिवर्तित है।`,
          }),
          type: 'warning',
          skipSound: true,
        }
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (req: ShiftRequest) => {
    setBusyId(req.id);
    try {
      await deleteShiftRequest(req.id);
      sendDualAlert(
        pickLang(lang, { ar: 'تم حذف الطلب', fr: 'Demande supprimée', amz: 'ⵉⵜⵜⵓⴽⴽⵙ ⵓⵙⵓⵜⵔ', en: 'Request deleted', es: 'Solicitud eliminada', zh: '申请已删除', pt: 'Pedido eliminado', de: 'Anfrage gelöscht', hi: 'अनुरोध हटाया गया' }),
        { type: 'success', skipSound: true }
      );
    } finally {
      setBusyId(null);
    }
  };

  const getBookingConflicts = (req: ShiftRequest) => {
    if (req.requestType === 'day_open' || req.requestType === 'slot_open') return [];
    return bookings.filter((b) => {
      if (b.barberId !== req.barberId) return false;
      if (['cancelled', 'rejected', 'no_show', 'completed'].includes(b.status)) return false;
      const effDate = b.rescheduledTo?.date || b.date;
      if (effDate !== req.targetDate) return false;
      if (req.targetSlots && req.targetSlots.length > 0) {
        const effTime = (b.rescheduledTo?.time || b.timeSlot).trim();
        return req.targetSlots.includes(effTime);
      }
      return true;
    });
  };

  const getBarberColor = (id: string) =>
    mergedBarbers.find((m) => m.id === id)?.themeColor || '#D97706';

  return (
    <div className="space-y-5 text-xs">
      {/* Header & Summary Strip */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#141720] border border-stone-200 dark:border-zinc-800 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Calendar className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <span>
              {pickLang(lang, {
                ar: 'مخطط المناوبات والتوفر',
                fr: 'Planificateur d’équipes & disponibilités',
                amz: 'ⴰⵖⴰⵡⴰⵙ ⵏ ⵜⵡⵓⵔⵉ ⴷ ⵓⵜⵓⴼⵔ',
                en: 'Admin Shift & Availability Planner',
                es: 'Planificador de Turnos y Disponibilidad',
                zh: '管理员排班与可用时段规划',
                pt: 'Planeador de Turnos e Disponibilidade',
                de: 'Schicht- & Verfügbarkeitsplaner',
                hi: 'शिफ्ट और उपलब्धता योजनाकार',
              })}
            </span>
          </h3>
          <p className="text-[11px] text-slate-600 dark:text-zinc-400 mt-0.5">
            {role === 'master'
              ? pickLang(lang, {
                  ar: 'تقويم تفاعلي لتقديم تغييرات التوفر، وموافقة أو رفض الطلبات مع مزامنة فورية لنظام الحجز.',
                  fr: 'Calendrier interactif pour soumettre et valider les changements de disponibilité en temps réel.',
                  amz: 'ⴰⵙⵎⵍⵓⵙⵙⴰⵏ ⵉ ⵓⵙⵎⴰⵢⵏⵓ ⵏ ⵓⵜⵓⴼⵔ ⴷ ⵜⵓⵔⴰⴳⵜ ⵏ ⵉⵙⵓⵜⴰⵔ.',
                  en: 'Interactive calendar to submit, approve, or deny availability changes with real-time booking sync.',
                  es: 'Calendario interactivo para gestionar y aprobar cambios de disponibilidad en tiempo real.',
                  zh: '交互式日历：提交、批准或拒绝时段调整，并与预约系统实时同步。',
                  pt: 'Calendário interativo para submeter, aprovar ou recusar alterações de disponibilidade em tempo real.',
                  de: 'Interaktiver Kalender zum Einreichen, Genehmigen oder Ablehnen von Verfügbarkeiten mit Echtzeit-Synchronisation.',
                  hi: 'रीयल-टाइम बुकिंग सिंक के साथ उपलब्धता बदलाव सबमिट, स्वीकृत या अस्वीकार करने के लिए इंटरैक्टिव कैलेंडर।',
                })
              : pickLang(lang, {
                  ar: 'اضغط على أي يوم أو ساعة في التقويم لتقديم طلب تعديل توفرك أو إجازتك للمشرف العام.',
                  fr: 'Cliquez sur un jour ou créneau du calendrier pour soumettre une demande de congé ou modification.',
                  amz: 'ⴰⴷⵔ ⵖⴼ ⵡⴰⵙⵙ ⵏⵖ ⵜⴰⵙⵔⴰⴳⵜ ⵉ ⵓⵙⵓⵜⵔ ⵏ ⵓⵙⵓⵏⴼⵓ.',
                  en: 'Click any day or hour in the calendar to submit an availability or leave request.',
                  es: 'Haz clic en cualquier día u hora para solicitar un cambio o día libre.',
                  zh: '点击日历中的任意日期或时段，即可向管理员提交调班或休假申请。',
                  pt: 'Clique em qualquer dia ou hora do calendário para enviar um pedido de disponibilidade ou folga.',
                  de: 'Klicken Sie auf einen Tag oder eine Stunde im Kalender, um eine Änderung oder einen Urlaubsantrag zu senden.',
                  hi: 'उपलब्धता या छुट्टी का अनुरोध भेजने के लिए कैलेंडर में किसी भी दिन या समय पर क्लिक करें।',
                })}
          </p>
        </div>

        <div className="flex items-center gap-2.5 font-mono tabular-nums text-[11px] flex-shrink-0">
          <span className="px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-300 dark:border-amber-500/40 text-amber-800 dark:text-amber-300 font-bold">
            {pickLang(lang, { ar: 'معلق:', fr: 'En attente :', amz: 'ⵓⵔ ⵜⴰ:', en: 'Pending:', es: 'Pendiente:', zh: '待处理:', pt: 'Pendente:', de: 'Ausstehend:', hi: 'लंबित:' })} {pendingCount}
          </span>
          <span className="px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-300 dark:border-emerald-500/40 text-emerald-800 dark:text-emerald-300 font-bold">
            {pickLang(lang, { ar: 'معتمد:', fr: 'Approuvé :', amz: 'ⵉⵜⵜⵓⵇⴱⵍ:', en: 'Approved:', es: 'Aprobado:', zh: '已批准:', pt: 'Aprovado:', de: 'Genehmigt:', hi: 'स्वीकृत:' })} {approvedCount}
          </span>
        </div>
      </div>

      {/* INTERACTIVE CALENDAR-BASED AVAILABILITY REQUEST BUILDER */}
      <div className="rounded-2xl bg-white dark:bg-[#141720] border border-stone-200 dark:border-zinc-800 shadow-xs overflow-hidden">
        {/* Calendar Top Toolbar: Barber Selector + Week Navigator */}
        <div className="p-4 sm:p-5 border-b border-stone-200 dark:border-zinc-800 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="text-xs font-black text-slate-900 dark:text-white">
                {pickLang(lang, {
                  ar: '1. اختر الأيام أو الساعات من التقويم:',
                  fr: '1. Sélectionnez les jours ou créneaux du calendrier :',
                  amz: '1. ⵙⵜⵉ ⵓⵙⵙⴰⵏ ⵏⵖ ⵜⵉⵙⵔⴰⴳⵉⵏ ⵙⴳ ⵓⵙⵎⵍⵓⵙⵙⴰⵏ:',
                  en: '1. Select days or hours from the calendar:',
                  es: '1. Selecciona días u horas del calendario:',
                  zh: '1. 从日历中选择日期或时段：',
                  pt: '1. Selecione dias ou horas no calendário:',
                  de: '1. Tage oder Stunden im Kalender auswählen:',
                  hi: '1. कैलेंडर से दिन या घंटे चुनें:',
                })}
              </span>
              {role === 'barber' && (
                <span
                  className="text-[11px] font-bold px-2.5 py-0.5 rounded-lg border text-slate-900 dark:text-white"
                  style={{
                    backgroundColor: `${getBarberColor(effectiveBarberId)}20`,
                    borderColor: `${getBarberColor(effectiveBarberId)}60`,
                  }}
                >
                  {requesterBarberLabel}
                </span>
              )}
            </div>

            {role === 'master' && (
              <div className="flex flex-wrap items-center gap-1.5">
                {mergedBarbers.map((b) => {
                  const active = effectiveBarberId === b.id;
                  const color = b.themeColor || '#D97706';
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => handleSelectBarberForPlanner(b.id)}
                      className={`px-3 py-1.5 rounded-xl font-bold text-xs flex items-center gap-1.5 border transition-all cursor-pointer ${
                        active
                          ? 'text-white shadow-md'
                          : 'bg-stone-50 dark:bg-zinc-950 text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white border-stone-200 dark:border-zinc-800'
                      }`}
                      style={{
                        backgroundColor: active ? color : undefined,
                        borderColor: active ? color : undefined,
                      }}
                    >
                      <span
                        className="w-2 h-2 rounded-full flex-shrink-0"
                        style={{ backgroundColor: active ? '#fff' : color }}
                      />
                      <span>{b.name[lang] || b.name.ar || b.name.fr}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-stone-200 dark:border-zinc-800/70">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={weekOffset <= 0}
                onClick={() => setWeekOffset((w) => Math.max(0, w - 1))}
                className="px-2.5 py-1.5 rounded-lg bg-stone-50 dark:bg-zinc-950 hover:bg-stone-100 dark:hover:bg-zinc-800 disabled:opacity-40 disabled:cursor-not-allowed border border-stone-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-200 font-bold flex items-center gap-1 cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
                <span>{pickLang(lang, { ar: 'السابق', fr: 'Précédent', amz: 'ⵉⵣⵔⵉⵏ', en: 'Prev', es: 'Anterior', zh: '上一周', pt: 'Anterior', de: 'Zurück', hi: 'पिछला' })}</span>
              </button>
              <button
                type="button"
                onClick={() => setWeekOffset(0)}
                className={`px-2.5 py-1.5 rounded-lg font-bold border cursor-pointer ${
                  weekOffset === 0
                    ? 'bg-amber-500 text-black border-amber-400'
                    : 'bg-stone-50 dark:bg-zinc-950 hover:bg-stone-100 dark:hover:bg-zinc-800 border-stone-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-200'
                }`}
              >
                {pickLang(lang, { ar: 'الأسبوع الحالي', fr: 'Semaine actuelle', amz: 'ⵉⵎⴰⵍⴰⵙⵙ ⴰⴷ', en: 'Current Week', es: 'Semana actual', zh: '本周', pt: 'Semana atual', de: 'Aktuelle Woche', hi: 'वर्तमान सप्ताह' })}
              </button>
              <button
                type="button"
                onClick={() => setWeekOffset((w) => w + 1)}
                className="px-2.5 py-1.5 rounded-lg bg-stone-50 dark:bg-zinc-950 hover:bg-stone-100 dark:hover:bg-zinc-800 border border-stone-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-200 font-bold flex items-center gap-1 cursor-pointer"
              >
                <span>{pickLang(lang, { ar: 'التالي', fr: 'Suivant', amz: 'ⴷ-ⵉⴷⴷⴰⵏ', en: 'Next', es: 'Siguiente', zh: '下一周', pt: 'Seguinte', de: 'Weiter', hi: 'अगला' })}</span>
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-[10px]">
              <span className="flex items-center gap-1 text-emerald-700 dark:text-emerald-300 font-semibold">
                <span className="w-2.5 h-2.5 rounded bg-emerald-100 dark:bg-emerald-600/40 border border-emerald-400 dark:border-emerald-500/60 inline-block" />
                {pickLang(lang, { ar: 'متاح (اضغط لطلب حجب)', fr: 'Disponible (cliquer pour bloquer)', amz: 'ⵉⵍⵍⴰ (ⴰⴷⵔ ⵉ ⵓⵇⵇⵏ)', en: 'Available (click to block)', es: 'Disponible (clic para bloquear)', zh: '可用（点击申请屏蔽）', pt: 'Disponível (clique para bloquear)', de: 'Verfügbar (klicken zum Sperren)', hi: 'उपलब्ध (ब्लॉक करने हेतु क्लिक करें)' })}
              </span>
              <span className="flex items-center gap-1 text-red-700 dark:text-red-300 font-semibold">
                <span className="w-2.5 h-2.5 rounded bg-red-100 dark:bg-red-900/60 border border-red-400 dark:border-red-500/60 inline-block" />
                {pickLang(lang, { ar: 'محجوب (اضغط لطلب فتح)', fr: 'Bloqué (cliquer pour ouvrir)', amz: 'ⵉⵇⵇⵏ (ⴰⴷⵔ ⵉ ⵓⵕⵥⴰⵎ)', en: 'Blocked (click to open)', es: 'Bloqueado (clic para abrir)', zh: '已屏蔽（点击申请开放）', pt: 'Bloqueado (clique para abrir)', de: 'Gesperrt (klicken zum Öffnen)', hi: 'ब्लॉक (खोलने हेतु क्लिक करें)' })}
              </span>
              <span className="flex items-center gap-1 text-amber-700 dark:text-amber-300 font-semibold">
                <span className="w-2.5 h-2.5 rounded bg-amber-100 dark:bg-amber-500/40 border border-amber-400 inline-block" />
                {pickLang(lang, { ar: 'محدد / طلب معلق', fr: 'Sélectionné / En attente', amz: 'ⵉⵜⵜⵓⵙⵜⵉ / ⵓⵔ ⵜⴰ', en: 'Selected / Pending', es: 'Seleccionado / Pendiente', zh: '已选 / 待审批', pt: 'Selecionado / Pendente', de: 'Ausgewählt / Ausstehend', hi: 'चयनित / लंबित' })}
              </span>
              <button
                type="button"
                onClick={() => setShowAllHoursInGrid((prev) => !prev)}
                className={`px-2.5 py-1 rounded-lg border text-[10px] font-bold transition-colors cursor-pointer ${
                  showAllHoursInGrid
                    ? 'bg-amber-500 text-black border-amber-400'
                    : 'bg-stone-50 dark:bg-zinc-900 border-stone-300 dark:border-zinc-700 text-slate-700 dark:text-zinc-200 hover:border-amber-500/60'
                }`}
              >
                {showAllHoursInGrid
                  ? pickLang(lang, { ar: 'إخفاء ساعات خارج الدوام', fr: 'Masquer hors horaire', amz: 'ⴼⴼⵔ ⴱⵕⵕⴰ', en: 'Hide Off Hours', es: 'Ocultar fuera horario', zh: '隐藏非营业时段', pt: 'Ocultar fora de horário', de: 'Randzeiten ausblenden', hi: 'ऑफ़ ऑवर्स छुपाएं' })
                  : pickLang(lang, { ar: 'عرض كل الساعات (00:00 – 23:00)', fr: 'Tout afficher (00:00 – 23:00)', amz: 'ⵙⴽⵏ ⴰⴽⴽⵯ (00:00 – 23:00)', en: 'Show All Hours (00:00 – 23:00)', es: 'Ver todas las horas (00:00 – 23:00)', zh: '显示全天时段 (00:00 – 23:00)', pt: 'Mostrar todas as horas (00:00 – 23:00)', de: 'Alle Stunden anzeigen (00:00 – 23:00)', hi: 'सभी घंटे दिखाएं (00:00 – 23:00)' })}
              </button>
            </div>
          </div>
        </div>

        {/* Interactive 7-Day Weekly Calendar Table */}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-center">
            <thead>
              <tr className="bg-stone-100 dark:bg-zinc-950 border-b border-stone-200 dark:border-zinc-800">
                <th className="p-2.5 text-start font-black text-slate-600 dark:text-zinc-400 w-20 border-l border-stone-200 dark:border-zinc-800/80">
                  {pickLang(lang, { ar: 'التوقيت', fr: 'Heure', amz: 'ⴰⴽⵓⴷ', en: 'Time', es: 'Hora', zh: '时间', pt: 'Hora', de: 'Uhrzeit', hi: 'समय' })}
                </th>
                {weekDays.map((day) => {
                  const avail = evaluateBarberDayAvailability(
                    effectiveBarberId,
                    day.dateStr,
                    schedules,
                    bookings
                  );
                  const isSelectedDay = targetDate === day.dateStr;
                  const dayPending = pendingForCalendar.some(
                    (r) => r.targetDate === day.dateStr && (!r.targetSlots || r.targetSlots.length === 0)
                  );

                  return (
                    <th
                      key={day.dateStr}
                      className={`p-2 border-l border-stone-200 dark:border-zinc-800/70 align-top ${
                        isSelectedDay
                          ? 'bg-amber-50 dark:bg-amber-500/15'
                          : day.dateStr === todayStr
                          ? 'bg-stone-50 dark:bg-zinc-900/60'
                          : ''
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="font-black text-xs text-slate-900 dark:text-white">
                          {day.label[lang] || day.label.ar}
                        </div>
                        <div className="font-mono text-[10px] text-slate-500 dark:text-zinc-400 tabular-nums">
                          {day.shortDate}
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            handleCalendarDayClick(day.dateStr, avail.isBarberOffDay)
                          }
                          className={`w-full py-1 px-1.5 rounded-lg text-[10px] font-bold border transition-colors cursor-pointer ${
                            isSelectedDay && (requestType === 'day_off' || requestType === 'day_open')
                              ? 'bg-amber-500 text-black border-amber-400'
                              : avail.isBarberOffDay
                              ? 'bg-red-50 dark:bg-red-950/60 border-red-300 dark:border-red-500/50 text-red-700 dark:text-red-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 hover:text-emerald-700 dark:hover:text-emerald-200'
                              : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-300 hover:bg-amber-50 dark:hover:bg-amber-500/20 hover:text-amber-800 dark:hover:text-amber-200'
                          }`}
                        >
                          {dayPending
                            ? pickLang(lang, { ar: '⏳ طلب معلق', fr: '⏳ En attente', amz: '⏳ ⵓⵔ ⵜⴰ', en: '⏳ Pending', es: '⏳ Pendiente', zh: '⏳ 待处理', pt: '⏳ Pendente', de: '⏳ Ausstehend', hi: '⏳ लंबित' })
                            : avail.isBarberOffDay
                            ? pickLang(lang, { ar: 'عطلة (اطلب فتحاً)', fr: 'Repos (ouvrir)', amz: 'ⴰⵙⵓⵏⴼⵓ (ⵕⵥⵎ)', en: 'Off (Request Open)', es: 'Libre (abrir)', zh: '休假（申请开放）', pt: 'Folga (pedir abertura)', de: 'Frei (Öffnung anfragen)', hi: 'छुट्टी (खोलने का अनुरोध)' })
                            : pickLang(lang, { ar: 'يوم عمل (اطلب إجازة)', fr: 'Travail (congé)', amz: 'ⵜⴰⵡⵓⵔⵉ (ⴰⵙⵓⵏⴼⵓ)', en: 'Workday (Req. Off)', es: 'Laboral (pedir libre)', zh: '工作日（申请休假）', pt: 'Trabalho (pedir folga)', de: 'Arbeitstag (Frei anfragen)', hi: 'कार्यदिवस (छुट्टी मांगें)' })}
                        </button>
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {visibleCalendarHours.map((slot) => {
                const slotMins = parseSlotMinutes(slot);
                return (
                <tr
                  key={slot}
                  className="border-b border-stone-200 dark:border-zinc-800/60 last:border-b-0 hover:bg-stone-50 dark:hover:bg-zinc-900/40"
                >
                  <td
                    dir="ltr"
                    className="p-2 font-mono font-black text-xs text-slate-700 dark:text-zinc-300 bg-stone-50 dark:bg-zinc-950/70 border-l border-stone-200 dark:border-zinc-800/80 tabular-nums"
                  >
                    {formatTimeHM(slot)}
                  </td>

                  {weekDays.map((day) => {
                    const isPastTodaySlot = day.dateStr === todayStr && slotMins <= nowMinutes;
                    if (isPastTodaySlot) {
                      return (
                        <td
                          key={`${day.dateStr}-${slot}`}
                          className="p-1.5 border-l border-stone-200 dark:border-zinc-800/60 bg-stone-100/40 dark:bg-zinc-950/25"
                        >
                          <div className="py-1.5 rounded-lg text-[10px] text-slate-300 dark:text-zinc-700 select-none">
                            —
                          </div>
                        </td>
                      );
                    }

                    const inSalonHours = day.salonSlots.includes(slot);
                    const isDayOff =
                      activeSchedule.offWeekdays.includes(day.weekday) ||
                      activeSchedule.offDates.includes(day.dateStr);

                    if (isDayOff) {
                      return (
                        <td
                          key={`${day.dateStr}-${slot}`}
                          className="p-1.5 border-l border-stone-200 dark:border-zinc-800/60 bg-stone-100/70 dark:bg-zinc-950/40"
                        >
                          <div className="py-1.5 rounded-lg text-[10px] text-slate-400 dark:text-zinc-600 font-medium">
                            {pickLang(lang, { ar: 'عطلة', fr: 'Congé', amz: 'ⴰⵙⵓⵏⴼⵓ', en: 'Holiday', es: 'Libre', zh: '休假', pt: 'Folga', de: 'Frei', hi: 'छुट्टी' })}
                          </div>
                        </td>
                      );
                    }

                    if (!inSalonHours) {
                      const isStagedOut =
                        targetDate === day.dateStr && selectedSlots.includes(slot);
                      const hasPendingOutReq = pendingForCalendar.some(
                        (r) =>
                          r.targetDate === day.dateStr &&
                          r.targetSlots?.includes(slot)
                      );
                      return (
                        <td
                          key={`${day.dateStr}-${slot}`}
                          className="p-1.5 border-l border-stone-200 dark:border-zinc-800/60 bg-stone-50/70 dark:bg-zinc-950/35"
                        >
                          <button
                            type="button"
                            onClick={() => handleCalendarSlotClick(day.dateStr, slot, true)}
                            className={`w-full py-1.5 px-1.5 rounded-lg border text-[10px] font-bold transition-all cursor-pointer ${
                              isStagedOut
                                ? 'bg-amber-500 text-black border-amber-400 shadow-sm'
                                : hasPendingOutReq
                                ? 'bg-amber-100 dark:bg-amber-500/20 border-amber-400 dark:border-amber-400/60 text-amber-900 dark:text-amber-200'
                                : 'border-dashed border-stone-300 dark:border-zinc-700 text-slate-500 dark:text-zinc-400 hover:bg-emerald-50 hover:border-emerald-400 hover:text-emerald-700 dark:hover:bg-emerald-950/40 dark:hover:border-emerald-500/50 dark:hover:text-emerald-300'
                            }`}
                          >
                            {isStagedOut
                              ? pickLang(lang, { ar: 'محدد ✓', fr: 'Sélectionné', amz: 'ⵉⵜⵜⵓⵙⵜⵉ', en: 'Selected', es: 'Selec.', zh: '已选 ✓', pt: 'Selec.', de: 'Gewählt', hi: 'चयनित ✓' })
                              : hasPendingOutReq
                              ? pickLang(lang, { ar: '⏳ معلق', fr: '⏳ Attente', amz: '⏳ ⵓⵔ ⵜⴰ', en: '⏳ Pending', es: '⏳ Pend.', zh: '⏳ 待审', pt: '⏳ Pend.', de: '⏳ Offen', hi: '⏳ लंबित' })
                              : `+ ${pickLang(lang, { ar: 'خارج الدوام', fr: 'Hors horaire', amz: 'ⴱⵕⵕⴰ', en: 'Off Hours', es: 'Fuera horario', zh: '加班时段', pt: 'Extra', de: 'Randzeit', hi: 'अतिरिक्त' })}`}
                          </button>
                        </td>
                      );
                    }

                    const bookedItem = barberBookingsMap.get(`${day.dateStr}@${slot}`);
                    const key = `${day.dateStr}@${slot}`;
                    const isBlocked =
                      activeSchedule.dateSlotBlocks.includes(key) ||
                      (activeSchedule.dateSlotBreaks || []).includes(key) ||
                      activeSchedule.breakSlots.includes(slot);
                    const isStaged =
                      targetDate === day.dateStr && selectedSlots.includes(slot);
                    const hasPendingSlotReq = pendingForCalendar.some(
                      (r) =>
                        r.targetDate === day.dateStr &&
                        r.targetSlots?.includes(slot)
                    );

                    if (bookedItem) {
                      return (
                        <td
                          key={`${day.dateStr}-${slot}`}
                          className="p-1.5 border-l border-stone-200 dark:border-zinc-800/60"
                        >
                          <div
                            className="py-1.5 px-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/60 border border-blue-300 dark:border-blue-500/45 text-blue-800 dark:text-blue-200 text-[10px] font-bold truncate"
                            title={`${bookedItem.ticketNumber} — ${bookedItem.clientName}`}
                          >
                            📅 {bookedItem.clientName.split(' ')[0]}
                          </div>
                        </td>
                      );
                    }

                    return (
                      <td
                        key={`${day.dateStr}-${slot}`}
                        className="p-1.5 border-l border-stone-200 dark:border-zinc-800/60"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            handleCalendarSlotClick(day.dateStr, slot, isBlocked)
                          }
                          className={`w-full py-1.5 px-1.5 rounded-lg border text-[10px] font-bold transition-all cursor-pointer ${
                            isStaged
                              ? 'bg-amber-500 text-black border-amber-400 shadow-sm'
                              : hasPendingSlotReq
                              ? 'bg-amber-100 dark:bg-amber-500/20 border-amber-400 dark:border-amber-400/60 text-amber-900 dark:text-amber-200'
                              : isBlocked
                              ? 'bg-red-50 hover:bg-emerald-50 border-red-300 text-red-700 hover:text-emerald-700 dark:bg-red-950/65 dark:hover:bg-emerald-950/60 dark:border-red-500/55 dark:text-red-200 dark:hover:text-emerald-200'
                              : 'bg-emerald-50 hover:bg-amber-50 border-emerald-300 hover:border-amber-400 text-emerald-700 hover:text-amber-800 dark:bg-emerald-950/35 dark:hover:bg-amber-500/20 dark:border-emerald-500/35 dark:hover:border-amber-500/60 dark:text-emerald-300 dark:hover:text-amber-200'
                          }`}
                        >
                          {isStaged
                            ? pickLang(lang, { ar: '✓ محدد للطلب', fr: '✓ Sélectionné', amz: '✓ ⵉⵜⵜⵓⵙⵜⵉ', en: '✓ Selected', es: '✓ Selec.', zh: '✓ 已选', pt: '✓ Selec.', de: '✓ Gewählt', hi: '✓ चयनित' })
                            : hasPendingSlotReq
                            ? pickLang(lang, { ar: '⏳ معلق', fr: '⏳ Attente', amz: '⏳ ⵓⵔ ⵜⴰ', en: '⏳ Pending', es: '⏳ Pend.', zh: '⏳ 待审', pt: '⏳ Pend.', de: '⏳ Offen', hi: '⏳ लंबित' })
                            : isBlocked
                            ? pickLang(lang, { ar: '⏸ محجوب', fr: '⏸ Bloqué', amz: '⏸ ⵉⵇⵇⵏ', en: '⏸ Blocked', es: '⏸ Bloq.', zh: '⏸ 已屏蔽', pt: '⏸ Bloq.', de: '⏸ Gesperrt', hi: '⏸ ब्लॉक' })
                            : pickLang(lang, { ar: '✓ متاح', fr: '✓ Libre', amz: '✓ ⵉⵍⵍⴰ', en: '✓ Open', es: '✓ Libre', zh: '✓ 可用', pt: '✓ Livre', de: '✓ Frei', hi: '✓ उपलब्ध' })}
                        </button>
                      </td>
                    );
                  })}
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Request Confirmation & Submission Bar */}
        <form
          onSubmit={handleSubmitRequest}
          className="p-4 sm:p-5 bg-stone-50 dark:bg-[#191D28] border-t border-stone-200 dark:border-zinc-800 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-black text-slate-900 dark:text-white text-xs flex items-center gap-1.5">
              <Send className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span>
                {pickLang(lang, {
                  ar: '2. تفاصيل طلب تعديل التوفر المحدد',
                  fr: '2. Détails de la demande sélectionnée',
                  amz: '2. ⵉⴼⵔⵓⵔⵉⵜⵏ ⵏ ⵓⵙⵓⵜⵔ',
                  en: '2. Request Details',
                  es: '2. Detalles de la solicitud',
                  zh: '2. 所选调整申请详情',
                  pt: '2. Detalhes do pedido selecionado',
                  de: '2. Details der ausgewählten Anfrage',
                  hi: '2. चयनित अनुरोध का विवरण',
                })}
              </span>
            </span>

            {/* Mode Switcher */}
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { id: 'slot_block', label: pickLang(lang, { ar: 'حجب ساعات', fr: 'Bloquer heures', amz: 'ⵇⵇⵏ ⵜⵉⵙⵔⴰⴳⵉⵏ', en: 'Block Hours', es: 'Bloquear horas', zh: '屏蔽时段', pt: 'Bloquear horas', de: 'Stunden sperren', hi: 'घंटे ब्लॉक करें' }), icon: Clock },
                { id: 'slot_open', label: pickLang(lang, { ar: 'فتح ساعات', fr: 'Ouvrir heures', amz: 'ⵕⵥⵎ ⵜⵉⵙⵔⴰⴳⵉⵏ', en: 'Open Hours', es: 'Abrir horas', zh: '开放时段', pt: 'Abrir horas', de: 'Stunden öffnen', hi: 'घंटे खोलें' }), icon: CalendarCheck2 },
                { id: 'day_off', label: pickLang(lang, { ar: 'يوم إجازة', fr: 'Jour de congé', amz: 'ⴰⵙⵙ ⵏ ⵓⵙⵓⵏⴼⵓ', en: 'Day Off', es: 'Día libre', zh: '休假日', pt: 'Dia de folga', de: 'Freier Tag', hi: 'छुट्टी का दिन' }), icon: CalendarOff },
                { id: 'day_open', label: pickLang(lang, { ar: 'فتح يوم', fr: 'Ouvrir jour', amz: 'ⵕⵥⵎ ⴰⵙⵙ', en: 'Open Day', es: 'Abrir día', zh: '开放整日', pt: 'Abrir dia', de: 'Tag öffnen', hi: 'दिन खोलें' }), icon: CalendarCheck2 },
                { id: 'shift_swap', label: pickLang(lang, { ar: 'تبديل مناوبة', fr: 'Échanger', amz: 'ⵙⵏⴼⵍ ⵜⴰⵡⵓⵔⵉ', en: 'Shift Swap', es: 'Cambiar turno', zh: '调换班次', pt: 'Trocar turno', de: 'Schicht tauschen', hi: 'शिफ्ट बदलें' }), icon: Repeat },
              ].map((opt) => {
                const Icon = opt.icon;
                const active = requestType === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setRequestType(opt.id as ShiftRequestType);
                      if (opt.id === 'day_off' || opt.id === 'day_open') {
                        setSelectedSlots([]);
                      }
                    }}
                    className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer ${
                      active
                        ? 'bg-amber-500 text-black border-amber-400'
                        : 'bg-white dark:bg-zinc-900 text-slate-700 dark:text-zinc-300 border-stone-200 dark:border-zinc-800 hover:border-stone-300 dark:hover:border-zinc-700'
                    }`}
                  >
                    <Icon className="w-3 h-3" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-3">
              <label className="block text-[11px] text-slate-600 dark:text-zinc-400 mb-1 font-bold">
                {pickLang(lang, { ar: 'التاريخ المحدد', fr: 'Date choisie', amz: 'ⴰⵙⴰⴽⵓⴷ ⵉⵜⵜⵓⵙⵜⵉⵏ', en: 'Selected Date', es: 'Fecha', zh: '所选日期', pt: 'Data selecionada', de: 'Ausgewähltes Datum', hi: 'चयनित तिथि' })}
              </label>
              <input
                type="date"
                value={targetDate}
                min={todayStr}
                onChange={(e) => {
                  setTargetDate(e.target.value);
                  setSelectedSlots([]);
                }}
                required
                className="w-full bg-white dark:bg-zinc-900 border border-stone-300 dark:border-zinc-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white font-mono focus:outline-none focus:border-amber-500"
              />
            </div>

            {requestType === 'shift_swap' ? (
              <>
                <div className="md:col-span-3">
                  <label className="block text-[11px] text-amber-700 dark:text-amber-300 mb-1 font-bold">
                    {pickLang(lang, { ar: 'الحلاق البديل في التبديل', fr: 'Barbier d’échange', amz: 'ⴰⵎⵣⵣⴰⴳ ⴰⵎⴰⴷⴷⴰⴽⴽʷⵍ', en: 'Swap With Barber', es: 'Intercambiar con', zh: '换班理发师', pt: 'Trocar com barbeiro', de: 'Tauschen mit Barbier', hi: 'किस नाई से बदलें' })}
                  </label>
                  <select
                    value={swapWithBarberId}
                    onChange={(e) => setSwapWithBarberId(e.target.value)}
                    className="w-full bg-white dark:bg-zinc-900 border border-stone-300 dark:border-zinc-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
                  >
                    {colleagueOptions.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name[lang] || c.name.ar || c.name.fr}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="md:col-span-3">
                  <label className="block text-[11px] text-slate-600 dark:text-zinc-400 mb-1 font-bold">
                    {pickLang(lang, { ar: 'تاريخ التغطية البديل (اختياري)', fr: 'Date de remplacement (opt.)', amz: 'ⴰⵙⴰⴽⵓⴷ ⵏ ⵓⵙⵏⴼⵍ', en: 'Replacement Date (opt.)', es: 'Fecha reemplazo (opc.)', zh: '替班日期（可选）', pt: 'Data de substituição (opc.)', de: 'Ersatzdatum (opt.)', hi: 'बदली की तिथि (वैकल्पिक)' })}
                  </label>
                  <input
                    type="date"
                    value={swapDate}
                    min={todayStr}
                    onChange={(e) => setSwapDate(e.target.value)}
                    className="w-full bg-white dark:bg-zinc-900 border border-stone-300 dark:border-zinc-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white font-mono focus:outline-none focus:border-amber-500"
                  />
                </div>
              </>
            ) : (
              <div className="md:col-span-6">
                <label className="block text-[11px] text-slate-600 dark:text-zinc-400 mb-1 font-bold">
                  {requestType === 'day_off' || requestType === 'day_open'
                    ? pickLang(lang, { ar: 'نطاق التعديل', fr: 'Portée', amz: 'ⴰⵙⴰⵜⴰⵍ', en: 'Scope', es: 'Alcance', zh: '调整范围', pt: 'Âmbito', de: 'Umfang', hi: 'दायरा' })
                    : pickLang(lang, { ar: 'الساعات المحددة من التقويم', fr: 'Créneaux sélectionnés', amz: 'ⵜⵉⵙⵔⴰⴳⵉⵏ ⵉⵜⵜⵓⵙⵜⵉⵏ', en: 'Selected Time Slots', es: 'Horas seleccionadas', zh: '日历中已选时段', pt: 'Horários selecionados', de: 'Gewählte Zeitfenster', hi: 'चयनित समय स्लॉट' })}
                </label>
                {requestType === 'day_off' || requestType === 'day_open' ? (
                  <div className="px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-300 font-bold">
                    {requestType === 'day_off'
                      ? pickLang(lang, { ar: `يوم عطلة كامل بتاريخ ${formatDateDMY(targetDate)}`, fr: `Journée complète de congé : ${formatDateDMY(targetDate)}`, amz: `ⴰⵙⵙ ⵏ ⵓⵙⵓⵏⴼⵓ ${formatDateDMY(targetDate)}`, en: `Full day off on ${formatDateDMY(targetDate)}`, es: `Día libre completo el ${formatDateDMY(targetDate)}`, zh: `${formatDateDMY(targetDate)} 全天休假`, pt: `Dia inteiro de folga em ${formatDateDMY(targetDate)}`, de: `Ganzer freier Tag am ${formatDateDMY(targetDate)}`, hi: `${formatDateDMY(targetDate)} को पूरे दिन की छुट्टी` })
                      : pickLang(lang, { ar: `فتح يوم عمل كامل بتاريخ ${formatDateDMY(targetDate)}`, fr: `Ouvrir journée complète : ${formatDateDMY(targetDate)}`, amz: `ⵕⵥⵎ ⴰⵙⵙ ${formatDateDMY(targetDate)}`, en: `Open full workday on ${formatDateDMY(targetDate)}`, es: `Abrir día completo el ${formatDateDMY(targetDate)}`, zh: `${formatDateDMY(targetDate)} 开放全天营业`, pt: `Abrir dia completo em ${formatDateDMY(targetDate)}`, de: `Ganzen Arbeitstag am ${formatDateDMY(targetDate)} öffnen`, hi: `${formatDateDMY(targetDate)} को पूरा कार्यदिवस खोलें` })}
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {salonSlotsForTarget.map((slot) => {
                      const active = selectedSlots.includes(slot);
                      return (
                        <button
                          key={slot}
                          type="button"
                          onClick={() => handleToggleSlotPill(slot)}
                          className={`px-2.5 py-1.5 rounded-lg border font-mono text-[11px] font-bold cursor-pointer ${
                            active
                              ? 'bg-amber-500 text-black border-amber-400'
                              : 'bg-white dark:bg-zinc-900 border-stone-200 dark:border-zinc-800 text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          {formatTimeHM(slot)}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            <div className="md:col-span-3">
              <label className="block text-[11px] text-slate-600 dark:text-zinc-400 mb-1 font-bold">
                {pickLang(lang, { ar: 'ملاحظة / سبب (اختياري)', fr: 'Note / Motif (optionnel)', amz: 'ⵜⴰⵎⵍⴰⵢⵜ (ⵓⵔ ⵉⴱⵣⵣⵉⵣ)', en: 'Note / Reason (optional)', es: 'Nota / Motivo (opc.)', zh: '备注 / 原因（可选）', pt: 'Nota / Motivo (opcional)', de: 'Notiz / Grund (opt.)', hi: 'नोट / कारण (वैकल्पिक)' })}
              </label>
              <input
                type="text"
                maxLength={250}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={pickLang(lang, { ar: 'سبب التعديل...', fr: 'Motif...', amz: 'ⵜⴰⵎⵍⴰⵢⵜ...', en: 'Reason...', es: 'Motivo...', zh: '调整原因…', pt: 'Motivo...', de: 'Grund...', hi: 'कारण...' })}
                className="w-full bg-white dark:bg-zinc-900 border border-stone-300 dark:border-zinc-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-zinc-500 focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-[11px] text-slate-600 dark:text-zinc-400">
              {selectedSlots.length > 0
                ? `${pickLang(lang, { ar: 'الساعات المحددة:', fr: 'Créneaux :', amz: 'ⵜⵉⵙⵔⴰⴳⵉⵏ:', en: 'Selected slots:', es: 'Horas:', zh: '已选时段:', pt: 'Horários:', de: 'Gewählte Zeiten:', hi: 'चयनित स्लॉट:' })} ${selectedSlots.join(' · ')}`
                : pickLang(lang, {
                    ar: 'اضغط على خلايا التقويم أعلاه لتحديد أو تعديل الساعات بسهولة.',
                    fr: 'Cliquez sur les cellules du calendrier ci-dessus pour sélectionner vos créneaux.',
                    amz: 'ⴰⴷⵔ ⵖⴼ ⵜⵙⵔⴰⴳⵉⵏ ⴰⴼⵍⵍⴰ.',
                    en: 'Click calendar cells above to select or modify slots easily.',
                    es: 'Haz clic en las celdas del calendario arriba para seleccionar horas.',
                    zh: '点击上方日历单元格即可轻松选择或修改时段。',
                    pt: 'Clique nas células do calendário acima para selecionar horários facilmente.',
                    de: 'Klicken Sie oben auf Kalenderzellen, um Zeitfenster auszuwählen.',
                    hi: 'स्लॉट चुनने या बदलने के लिए ऊपर कैलेंडर सेल पर क्लिक करें।',
                  })}
            </span>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-black font-black text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              {submitting ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              <span>
                {pickLang(lang, {
                  ar: 'إرسال طلب تغيير التوفر',
                  fr: 'Envoyer la demande',
                  amz: 'ⴰⵣⵏ ⴰⵙⵓⵜⵔ',
                  en: 'Submit Availability Request',
                  es: 'Enviar solicitud',
                  zh: '提交时段调整申请',
                  pt: 'Enviar pedido de disponibilidade',
                  de: 'Verfügbarkeitsanfrage senden',
                  hi: 'उपलब्धता अनुरोध भेजें',
                })}
              </span>
            </button>
          </div>
        </form>
      </div>

      {/* MASTER ADMIN APPROVAL / DENY QUEUE & REQUEST HISTORY */}
      <div className="space-y-3">
        <div className="p-3.5 rounded-2xl bg-white dark:bg-[#141720] border border-stone-200 dark:border-zinc-800 shadow-xs flex flex-wrap items-center justify-between gap-2">
          <span className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span>
              {role === 'master'
                ? pickLang(lang, {
                    ar: 'طلبات تغيير التوفر والمناوبات (قبول أو رفض مع المزامنة التلقائية)',
                    fr: 'Demandes de disponibilité et d’échanges (approbation avec synchro auto)',
                    amz: 'ⵉⵙⵓⵜⴰⵔ ⵏ ⵓⵙⵏⴼⵍ ⵏ ⵜⵡⵓⵔⵉ',
                    en: 'Shift & Availability Requests (Approve / Deny with Auto-Sync)',
                    es: 'Solicitudes de turnos (aprobar o rechazar con sincronización)',
                    zh: '排班与可用时段申请（批准或拒绝并自动同步）',
                    pt: 'Pedidos de turnos e disponibilidade (aprovar/recusar com sincronização)',
                    de: 'Schicht- & Verfügbarkeitsanfragen (Genehmigen/Ablehnen mit Auto-Sync)',
                    hi: 'शिफ्ट और उपलब्धता अनुरोध (ऑटो-सिंक के साथ स्वीकृत/अस्वीकार)',
                  })
                : pickLang(lang, {
                    ar: 'سجل طلباتك المقدمة وحالة الموافقة',
                    fr: 'Historique de vos demandes et statuts',
                    amz: 'ⴰⵎⵣⵔⵓⵢ ⵏ ⵉⵙⵓⵜⴰⵔ ⵏⵏⴽ',
                    en: 'Your Submitted Requests & Approval Status',
                    es: 'Historial de tus solicitudes',
                    zh: '您提交的申请记录及审批状态',
                    pt: 'Histórico dos seus pedidos e estado de aprovação',
                    de: 'Ihre gesendeten Anfragen & Genehmigungsstatus',
                    hi: 'आपके सबमिट किए गए अनुरोध और स्वीकृति स्थिति',
                  })}
            </span>
          </span>

          <div className="flex items-center gap-1.5 overflow-x-auto">
            {[
              { id: 'all', label: pickLang(lang, { ar: 'الكل', fr: 'Tous', amz: 'ⴰⴽⴽʷ', en: 'All', es: 'Todos', zh: '全部', pt: 'Todos', de: 'Alle', hi: 'सभी' }) },
              { id: 'pending', label: `${pickLang(lang, { ar: 'معلق', fr: 'Attente', amz: 'ⵓⵔ ⵜⴰ', en: 'Pending', es: 'Pendiente', zh: '待处理', pt: 'Pendente', de: 'Ausstehend', hi: 'लंबित' })} (${pendingCount})` },
              { id: 'approved', label: pickLang(lang, { ar: 'مقبول ✓', fr: 'Approuvé ✓', amz: 'ⵉⵜⵜⵓⵇⴱⵍ ✓', en: 'Approved ✓', es: 'Aprobado ✓', zh: '已批准 ✓', pt: 'Aprovado ✓', de: 'Genehmigt ✓', hi: 'स्वीकृत ✓' }) },
              { id: 'rejected', label: pickLang(lang, { ar: 'مرفوض', fr: 'Refusé', amz: 'ⵉⵜⵜⵓⵢⴰⴳⵉ', en: 'Rejected', es: 'Rechazado', zh: '已拒绝', pt: 'Recusado', de: 'Abgelehnt', hi: 'अस्वीकृत' }) },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id as typeof statusFilter)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap cursor-pointer ${
                  statusFilter === tab.id
                    ? 'bg-amber-500 text-black'
                    : 'bg-stone-100 dark:bg-zinc-950 text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white border border-stone-200 dark:border-zinc-800'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {visibleRequests.length === 0 ? (
          <div className="p-8 text-center rounded-2xl bg-white dark:bg-[#141720] border border-stone-200 dark:border-zinc-800 space-y-1.5">
            <Calendar className="w-7 h-7 text-slate-400 dark:text-zinc-600 mx-auto" />
            <p className="text-sm font-bold text-slate-600 dark:text-zinc-300">
              {pickLang(lang, {
                ar: 'لا توجد طلبات تغيير توفر في هذا القسم حالياً.',
                fr: 'Aucune demande de disponibilité dans cette section.',
                amz: 'ⵓⵔ ⵍⵍⵉⵏ ⵉⵙⵓⵜⴰⵔ ⴳ ⵓⴳⵣⵣⵓⵎ ⴰⴷ.',
                en: 'No availability change requests in this section.',
                es: 'No hay solicitudes en esta sección.',
                zh: '当前分类下暂无时段调整申请。',
                pt: 'Não existem pedidos de disponibilidade nesta secção.',
                de: 'Derzeit keine Verfügbarkeitsanfragen in diesem Bereich.',
                hi: 'इस अनुभाग में अभी कोई उपलब्धता अनुरोध नहीं है।',
              })}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {visibleRequests.map((req) => {
              const color = getBarberColor(req.barberId);
              const conflicts = req.status === 'pending' ? getBookingConflicts(req) : [];
              const isBusy = busyId === req.id;
              const meta = getRequestTypeMeta(req.requestType, lang);
              const reqBarberObj = mergedBarbers.find((m) => m.id === req.barberId);
              const reqBarberName = reqBarberObj ? (reqBarberObj.name[lang] || req.barberName) : req.barberName;
              const swapPartnerObj = req.swapWithBarberId
                ? mergedBarbers.find((m) => m.id === req.swapWithBarberId)
                : undefined;
              const swapPartnerName = swapPartnerObj
                ? swapPartnerObj.name[lang] || req.swapWithBarberName
                : req.swapWithBarberName;

              return (
                <div
                  key={req.id}
                  className={`p-4 rounded-2xl border space-y-2.5 shadow-xs ${
                    req.status === 'pending'
                      ? 'bg-white dark:bg-[#141720] border-amber-300 dark:border-amber-500/40'
                      : req.status === 'approved'
                      ? 'bg-emerald-50/60 dark:bg-emerald-950/15 border-emerald-300 dark:border-emerald-500/35'
                      : 'bg-stone-50 dark:bg-[#141720] border-stone-200 dark:border-zinc-800 opacity-85'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 font-black text-slate-900 dark:text-white text-xs">
                          <span
                            className="w-2.5 h-2.5 rounded-full"
                            style={{ backgroundColor: color }}
                          />
                          {reqBarberName}
                        </span>
                        <span className={`text-[11px] font-bold ${meta.tone}`}>
                          · {meta.label}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                            req.status === 'pending'
                              ? 'bg-amber-50 dark:bg-amber-500/15 border-amber-300 dark:border-amber-500/40 text-amber-800 dark:text-amber-300'
                              : req.status === 'approved'
                              ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-300 dark:border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                              : 'bg-red-50 dark:bg-red-500/15 border-red-300 dark:border-red-500/40 text-red-700 dark:text-red-300'
                          }`}
                        >
                          {req.status === 'pending'
                            ? pickLang(lang, { ar: 'قيد المراجعة', fr: 'En attente', amz: 'ⵓⵔ ⵜⴰ', en: 'Pending', es: 'Pendiente', zh: '审核中', pt: 'Em análise', de: 'Ausstehend', hi: 'समीक्षाधीन' })
                            : req.status === 'approved'
                            ? pickLang(lang, { ar: 'مقبول وتمت المزامنة ✓', fr: 'Approuvé & synchro ✓', amz: 'ⵉⵜⵜⵓⵇⴱⵍ ✓', en: 'Approved & Synced ✓', es: 'Aprobado ✓', zh: '已批准并同步 ✓', pt: 'Aprovado e sincronizado ✓', de: 'Genehmigt & synchronisiert ✓', hi: 'स्वीकृत और सिंक किया गया ✓' })
                            : pickLang(lang, { ar: 'مرفوض', fr: 'Refusé', amz: 'ⵉⵜⵜⵓⵢⴰⴳⵉ', en: 'Rejected', es: 'Rechazado', zh: '已拒绝', pt: 'Recusado', de: 'Abgelehnt', hi: 'अस्वीकृत' })}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-slate-700 dark:text-zinc-300 tabular-nums">
                        <span>📅 {formatDateDMY(req.targetDate)}</span>
                        {req.targetSlots && req.targetSlots.length > 0 && (
                          <span className="text-amber-700 dark:text-amber-300">
                            🕒 {req.targetSlots.map((s) => formatTimeHM(s)).join(' · ')}
                          </span>
                        )}
                        {req.requestType === 'shift_swap' && swapPartnerName && (
                          <span className="font-sans text-blue-700 dark:text-blue-300 font-bold">
                            ⇄ {pickLang(lang, { ar: `مع ${swapPartnerName}`, fr: `avec ${swapPartnerName}`, amz: `ⴷ ${swapPartnerName}`, en: `with ${swapPartnerName}`, es: `con ${swapPartnerName}`, zh: `与 ${swapPartnerName}`, pt: `com ${swapPartnerName}`, de: `mit ${swapPartnerName}`, hi: `${swapPartnerName} के साथ` })}
                            {req.swapDate ? ` (${formatDateDMY(req.swapDate)})` : ''}
                          </span>
                        )}
                      </div>
                    </div>

                    {(req.status === 'pending' || role === 'master') && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleDelete(req)}
                        className="p-1.5 rounded-lg text-slate-400 dark:text-zinc-500 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
                        title={pickLang(lang, { ar: 'حذف / سحب الطلب', fr: 'Supprimer la demande', amz: 'ⴽⴽⵙ ⴰⵙⵓⵜⵔ', en: 'Delete / Withdraw Request', es: 'Eliminar solicitud', zh: '删除 / 撤回申请', pt: 'Eliminar / Retirar pedido', de: 'Anfrage löschen / zurückziehen', hi: 'अनुरोध हटाएं / वापस लें' })}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {req.reason && (
                    <p className="text-[11px] text-slate-700 dark:text-zinc-300 bg-stone-50 dark:bg-[#191D28] px-2.5 py-1.5 rounded-lg border border-stone-200 dark:border-zinc-800">
                      {pickLang(lang, { ar: 'السبب:', fr: 'Motif :', amz: 'ⵜⴰⵎⵍⴰⵢⵜ:', en: 'Reason:', es: 'Motivo:', zh: '原因:', pt: 'Motivo:', de: 'Grund:', hi: 'कारण:' })} {req.reason}
                    </p>
                  )}

                  {conflicts.length > 0 && (
                    <div className="p-2 rounded-lg bg-orange-50 dark:bg-orange-950/40 border border-orange-300 dark:border-orange-500/40 text-orange-800 dark:text-orange-200 text-[11px] flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400 flex-shrink-0" />
                      <span>
                        {pickLang(lang, {
                          ar: `تنبيه: يوجد ${conflicts.length} موعد حجز نشط لهذا الحلاق في هذا التاريخ (${conflicts.map((c) => `${formatTimeHM(c.timeSlot)} ${c.clientName}`).slice(0, 2).join('، ')}).`,
                          fr: `Attention : ${conflicts.length} RDV actif(s) à cette date (${conflicts.map((c) => `${formatTimeHM(c.timeSlot)} ${c.clientName}`).slice(0, 2).join(', ')}).`,
                          amz: `ⵜⴰⵖⴹⴼⵜ: ⵍⵍⴰⵏ ${conflicts.length} ⵉⵎⵓⵄⵉⴷⵏ ⴳ ⵓⵙⴰⴽⵓⴷ ⴰⴷ.`,
                          en: `Warning: ${conflicts.length} active booking(s) on this date (${conflicts.map((c) => `${formatTimeHM(c.timeSlot)} ${c.clientName}`).slice(0, 2).join(', ')}).`,
                          es: `Aviso: ${conflicts.length} cita(s) activa(s) en esta fecha (${conflicts.map((c) => `${formatTimeHM(c.timeSlot)} ${c.clientName}`).slice(0, 2).join(', ')}).`,
                          zh: `提醒：该日期此理发师已有 ${conflicts.length} 个有效预约 (${conflicts.map((c) => `${formatTimeHM(c.timeSlot)} ${c.clientName}`).slice(0, 2).join(', ')})。`,
                          pt: `Aviso: existem ${conflicts.length} marcações ativas nesta data (${conflicts.map((c) => `${formatTimeHM(c.timeSlot)} ${c.clientName}`).slice(0, 2).join(', ')}).`,
                          de: `Warnung: ${conflicts.length} aktive Buchung(en) an diesem Datum (${conflicts.map((c) => `${formatTimeHM(c.timeSlot)} ${c.clientName}`).slice(0, 2).join(', ')}).`,
                          hi: `चेतावनी: इस तिथि पर ${conflicts.length} सक्रिय बुकिंग हैं (${conflicts.map((c) => `${formatTimeHM(c.timeSlot)} ${c.clientName}`).slice(0, 2).join(', ')})।`,
                        })}
                      </span>
                    </div>
                  )}

                  {req.reviewerNote && (
                    <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                      {pickLang(lang, { ar: 'رد الإدارة', fr: 'Réponse direction', amz: 'ⵜⴰⵎⵔⴰⵔⵓⵜ', en: 'Management note', es: 'Respuesta dirección', zh: '管理员回复', pt: 'Nota da gestão', de: 'Hinweis der Leitung', hi: 'प्रबंधन टिप्पणी' })} ({req.reviewedBy || 'Master Admin'}):{' '}
                      <span className="text-slate-800 dark:text-zinc-200 font-semibold">{req.reviewerNote}</span>
                    </div>
                  )}

                  {role === 'master' && req.status === 'pending' && (
                    <div className="pt-2 border-t border-stone-200 dark:border-zinc-800/80 flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={reviewNotes[req.id] || ''}
                        onChange={(e) =>
                          setReviewNotes((prev) => ({ ...prev, [req.id]: e.target.value }))
                        }
                        placeholder={pickLang(lang, {
                          ar: 'ملاحظة للموظف (اختياري)...',
                          fr: 'Note au collaborateur (optionnel)...',
                          amz: 'ⵜⴰⵎⵍⴰⵢⵜ (ⵓⵔ ⵉⴱⵣⵣⵉⵣ)...',
                          en: 'Note for staff (optional)...',
                          es: 'Nota para el personal (opcional)...',
                          zh: '给员工的备注（可选）…',
                          pt: 'Nota para o colaborador (opcional)...',
                          de: 'Notiz für Mitarbeiter (opt.)...',
                          hi: 'स्टाफ के लिए नोट (वैकल्पिक)...',
                        })}
                        className="flex-1 bg-stone-50 dark:bg-zinc-900 border border-stone-300 dark:border-zinc-800 rounded-lg px-2.5 py-1.5 text-[11px] text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-zinc-500 focus:outline-none focus:border-amber-500"
                      />
                      <div className="flex items-center gap-1.5 flex-shrink-0">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleApprove(req)}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          {isBusy ? (
                            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          )}
                          <span>
                            {pickLang(lang, { ar: 'موافقة ومزامنة ✓', fr: 'Approuver ✓', amz: 'ⵇⴱⵍ ✓', en: 'Approve & Sync ✓', es: 'Aprobar ✓', zh: '批准并同步 ✓', pt: 'Aprovar e Sinc. ✓', de: 'Genehmigen ✓', hi: 'स्वीकृत और सिंक ✓' })}
                          </span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleDeny(req)}
                          className="px-3 py-1.5 rounded-lg bg-red-50 hover:bg-red-600 border border-red-300 dark:bg-red-950/70 dark:hover:bg-red-600 dark:border-red-500/40 text-red-700 dark:text-red-200 hover:text-white font-bold text-[11px] flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>{pickLang(lang, { ar: 'رفض', fr: 'Refuser', amz: 'ⴰⴳⵉ', en: 'Deny', es: 'Rechazar', zh: '拒绝', pt: 'Recusar', de: 'Ablehnen', hi: 'अस्वीकार' })}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
