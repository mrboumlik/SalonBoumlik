import React, { useMemo, useState } from 'react';
import { BellRing, CalendarClock, MessageCircle, Scissors, UserCheck, Users } from 'lucide-react';
import { AppointmentBooking, CrmClientProfile, Language } from '../types';
import {
  getInactiveClientReminders,
  getUpcomingAppointmentReminders,
} from '../utils/smartReminders';
import { pickLang } from '../utils/i18n';
import { formatDateDMY, formatTimeHM, useTimeFormatMode } from '../utils/dateFormat';

interface SmartRemindersPanelProps {
  bookings: AppointmentBooking[];
  crmMap: Record<string, CrmClientProfile>;
  lang: Language;
  barberFilterId?: string;
}

export const SmartRemindersPanel: React.FC<SmartRemindersPanelProps> = ({
  bookings,
  crmMap,
  lang,
  barberFilterId = 'all',
}) => {
  const [timeFormatMode] = useTimeFormatMode();
  const [subTab, setSubTab] = useState<'upcoming' | 'inactive'>('upcoming');
  const [inactiveDays, setInactiveDays] = useState<21 | 30 | 45>(21);
  const [barberFilter, setBarberFilter] = useState<string>(barberFilterId || 'all');

  const upcomingList = useMemo(() => {
    const all = getUpcomingAppointmentReminders(bookings, 48, lang);
    if (barberFilter === 'all') return all;
    return all.filter((item) => item.preferredBarber.id === barberFilter);
  }, [bookings, barberFilter, lang]);

  const inactiveList = useMemo(() => {
    const all = getInactiveClientReminders(bookings, crmMap, inactiveDays, lang);
    if (barberFilter === 'all') return all;
    return all.filter((item) => item.preferredBarber.id === barberFilter);
  }, [bookings, crmMap, inactiveDays, barberFilter, lang]);

  const formatCountdown = (minutes: number): string => {
    if (minutes < 60) {
      return pickLang(lang, {
        ar: `بعد ${minutes} د`,
        fr: `Dans ${minutes} min`,
        en: `In ${minutes}m`,
        es: `En ${minutes}m`,
        amz: `ⴳ ${minutes}m`,
        zh: `${minutes} 分钟后`,
        pt: `Em ${minutes}m`,
        de: `In ${minutes} Min.`,
        hi: `${minutes} मि. में`,
      });
    }
    const hrs = Math.round(minutes / 60);
    if (hrs < 24) {
      return pickLang(lang, {
        ar: `بعد ${hrs} س`,
        fr: `Dans ${hrs}h`,
        en: `In ${hrs}h`,
        es: `En ${hrs}h`,
        amz: `ⴳ ${hrs}h`,
        zh: `${hrs} 小时后`,
        pt: `Em ${hrs}h`,
        de: `In ${hrs} Std.`,
        hi: `${hrs} घंटे में`,
      });
    }
    const days = Math.round(hrs / 24);
    return pickLang(lang, {
      ar: `بعد ${days} ي`,
      fr: `Dans ${days}j`,
      en: `In ${days}d`,
      es: `En ${days}d`,
      amz: `ⴳ ${days}j`,
      zh: `${days} 天后`,
      pt: `Em ${days}d`,
      de: `In ${days} T.`,
      hi: `${days} दिन में`,
    });
  };

  return (
    <div className="space-y-4">
      {/* Header & Sub-Tabs */}
      <div className="p-4 rounded-2xl bg-white dark:bg-[#141720] border border-amber-300/70 dark:border-amber-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <BellRing className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <h3 className="text-sm font-black text-slate-900 dark:text-white">
              {pickLang(lang, {
                ar: 'التذكيرات الذكية وإعادة الحجز عبر واتساب',
                fr: 'Rappels Intelligents & Relance WhatsApp',
                amz: 'ⵉⵙⴽⵜⵉⵢⵏ ⵉⵎⵉⵖⵉⵙⵏ ⴷ WhatsApp',
                en: 'Smart Reminders & WhatsApp Re-Booking',
                es: 'Recordatorios Inteligentes y WhatsApp',
                zh: '智能预约提醒与 WhatsApp 召回',
                pt: 'Lembretes Inteligentes e WhatsApp',
                de: 'Smarte Erinnerungen & WhatsApp',
                hi: 'स्मार्ट रिमाइंडर और WhatsApp री-बुकिंग',
              })}
            </h3>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-zinc-400">
            {pickLang(lang, {
              ar: 'أرسل تذكيراً سريعاً بضغطة واحدة قبل الموعد أو للزبناء الغائبين لأكثر من 3 أسابيع مع رابط الحلاق المفضل.',
              fr: 'Envoyez un rappel en 1 clic avant le RDV ou aux clients absents depuis +3 semaines avec le lien de leur barbier.',
              amz: 'ⴰⵣⵏ ⴰⵙⴽⵜⵉ ⵙ WhatsApp ⴷⴰⵜ ⵓⵙⵉⵀⵍ ⵏⵖ ⵉ ⵉⵎⵙⴰⵖⵏ ⵉⵖⴰⴱⵏ +3 ⵉⵎⴰⵍⴰⵙⵙⵏ.',
              en: 'Send one-click WhatsApp reminders before appointments or to clients inactive for 3+ weeks targeting their preferred barber.',
              es: 'Envía recordatorios por WhatsApp antes de la cita o a clientes inactivos (+3 semanas).',
              zh: '一键通过 WhatsApp 发送预约前提醒，或召回超过 3 周未到店的顾客。',
              pt: 'Envie lembretes por WhatsApp em 1 clique antes do horário ou para clientes inativos (+3 semanas).',
              de: 'Senden Sie Erinnerungen per WhatsApp vor Terminen oder an Kunden, die 3+ Wochen inaktiv sind.',
              hi: 'अपॉइंटमेंट से पहले या 3+ सप्ताह से अनुपस्थित ग्राहकों को पसंदीदा नाई के लिंक के साथ एक-क्लिक WhatsApp रिमाइंडर भेजें।',
            })}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setSubTab('upcoming')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border cursor-pointer transition-colors ${
              subTab === 'upcoming'
                ? 'bg-amber-600 dark:bg-amber-500 text-white dark:text-black border-amber-600 dark:border-amber-400'
                : 'bg-stone-50 dark:bg-zinc-900 text-slate-700 dark:text-zinc-300 border-stone-200 dark:border-zinc-800'
            }`}
          >
            <CalendarClock className="w-3.5 h-3.5" />
            <span>
              {pickLang(lang, {
                ar: `المواعيد القادمة (${upcomingList.length})`,
                fr: `À venir (${upcomingList.length})`,
                amz: `ⴷ ⵉⴷⴷⴰⵏ (${upcomingList.length})`,
                en: `Upcoming (${upcomingList.length})`,
                es: `Próximas (${upcomingList.length})`,
                zh: `即将到来 (${upcomingList.length})`,
                pt: `Próximos (${upcomingList.length})`,
                de: `Anstehend (${upcomingList.length})`,
                hi: `आगामी (${upcomingList.length})`,
              })}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('inactive')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border cursor-pointer transition-colors ${
              subTab === 'inactive'
                ? 'bg-emerald-600 text-white border-emerald-500'
                : 'bg-stone-50 dark:bg-zinc-900 text-slate-700 dark:text-zinc-300 border-stone-200 dark:border-zinc-800'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>
              {pickLang(lang, {
                ar: `غائبون +${inactiveDays} يوم (${inactiveList.length})`,
                fr: `Inactifs +${inactiveDays}j (${inactiveList.length})`,
                amz: `ⵉⵖⴰⴱⵏ +${inactiveDays}j (${inactiveList.length})`,
                en: `Inactive ${inactiveDays}+d (${inactiveList.length})`,
                es: `Inactivos +${inactiveDays}d (${inactiveList.length})`,
                zh: `流失 ${inactiveDays}+天 (${inactiveList.length})`,
                pt: `Inativos +${inactiveDays}d (${inactiveList.length})`,
                de: `Inaktiv ${inactiveDays}+T (${inactiveList.length})`,
                hi: `निष्क्रिय ${inactiveDays}+ दिन (${inactiveList.length})`,
              })}
            </span>
          </button>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'all', label: pickLang(lang, { ar: 'كل الحلاقين', fr: 'Tous', amz: 'ⴰⴽⴽⵯ', en: 'All Barbers', es: 'Todos', zh: '全部', pt: 'Todos', de: 'Alle', hi: 'सभी' }) },
            { id: 'hassan', label: 'حسن ايت بومليك' },
            { id: 'hamza', label: 'حمزة ايت بومليك' },
            { id: 'anouar-arif', label: 'انور عريف' },
            { id: 'lahcen-lhanz', label: 'لحسن الهنز' },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setBarberFilter(opt.id)}
              className={`px-2.5 py-1 rounded-lg border font-bold text-[11px] cursor-pointer transition-colors ${
                barberFilter === opt.id
                  ? 'bg-zinc-900 dark:bg-amber-500/20 text-white dark:text-amber-300 border-zinc-800 dark:border-amber-500/50'
                  : 'bg-white dark:bg-zinc-900 text-slate-600 dark:text-zinc-400 border-stone-200 dark:border-zinc-800'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {subTab === 'inactive' && (
          <div className="flex items-center gap-1 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg p-0.5">
            {([21, 30, 45] as const).map((days) => (
              <button
                key={days}
                type="button"
                onClick={() => setInactiveDays(days)}
                className={`px-2 py-1 rounded-md text-[10px] font-bold cursor-pointer ${
                  inactiveDays === days
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-600 dark:text-zinc-400'
                }`}
              >
                {days === 21 ? '3w+' : `${days}d+`}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Upcoming Appointment Reminders List */}
      {subTab === 'upcoming' && (
        <div className="space-y-2.5">
          {upcomingList.length === 0 ? (
            <div className="p-6 text-center rounded-2xl bg-white dark:bg-[#141720] border border-stone-200 dark:border-zinc-800 text-xs text-slate-500 dark:text-zinc-400">
              {pickLang(lang, {
                ar: 'لا توجد مواعيد قادمة خلال الـ 48 ساعة المقبلة تحتاج تذكيراً.',
                fr: 'Aucun rendez-vous dans les 48 prochaines heures.',
                amz: 'ⵓⵔ ⵍⵍⵉⵏ ⵉⵙⵉⵀⴰⵔⵏ ⴳ 48 ⵜⵙⵔⴰⴳⵉⵏ ⴷ ⵉⴷⴷⴰⵏ.',
                en: 'No upcoming appointments in the next 48 hours.',
                es: 'No hay citas en las próximas 48 horas.',
                zh: '未来 48 小时内无待提醒预约。',
                pt: 'Sem marcações nas próximas 48 horas.',
                de: 'Keine Termine in den nächsten 48 Stunden.',
                hi: 'अगले 48 घंटों में कोई आगामी अपॉइंटमेंट नहीं है।',
              })}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {upcomingList.map(({ booking, minutesUntil, urgency, preferredBarber, whatsappUrl }) => (
                <div
                  key={booking.id}
                  className="p-3.5 rounded-2xl bg-white dark:bg-[#141720] border border-stone-200 dark:border-zinc-800 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-black text-xs text-slate-900 dark:text-white truncate">
                        {booking.clientName}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold font-mono ${
                          urgency === 'soon'
                            ? 'bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300'
                            : urgency === 'today'
                            ? 'bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300'
                            : 'bg-stone-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300'
                        }`}
                      >
                        {formatCountdown(minutesUntil)}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600 dark:text-zinc-400 font-mono" dir="ltr">
                      <span>{formatDateDMY(booking.date)}</span>
                      <span>•</span>
                      <span className="font-bold text-slate-800 dark:text-zinc-200">{formatTimeHM(booking.timeSlot, timeFormatMode)}</span>
                      <span>•</span>
                      <span>{booking.ticketNumber}</span>
                    </div>
                    <div className="flex items-center gap-1 text-[10px] text-amber-700 dark:text-amber-300 font-bold">
                      <Scissors className="w-3 h-3 shrink-0" />
                      <span>{preferredBarber.nameAr}</span>
                    </div>
                  </div>

                  {whatsappUrl ? (
                    <a
                      href={whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[38px] px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] flex items-center gap-1.5 shrink-0 transition-colors"
                    >
                      <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {pickLang(lang, {
                          ar: 'تذكير واتساب',
                          fr: 'Rappel WA',
                          amz: 'WhatsApp',
                          en: 'WhatsApp',
                          es: 'WhatsApp',
                          zh: 'WhatsApp',
                          pt: 'WhatsApp',
                          de: 'WhatsApp',
                          hi: 'WhatsApp',
                        })}
                      </span>
                    </a>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Inactive Clients Re-Booking List */}
      {subTab === 'inactive' && (
        <div className="space-y-2.5">
          {inactiveList.length === 0 ? (
            <div className="p-6 text-center rounded-2xl bg-white dark:bg-[#141720] border border-stone-200 dark:border-zinc-800 text-xs text-slate-500 dark:text-zinc-400">
              {pickLang(lang, {
                ar: `ممتاز! لا يوجد زبناء غائبون لأكثر من ${inactiveDays} يوماً حالياً.`,
                fr: `Parfait ! Aucun client inactif depuis plus de ${inactiveDays} jours.`,
                amz: `ⵓⵔ ⵍⵍⵉⵏ ⵉⵎⵙⴰⵖⵏ ⵉⵖⴰⴱⵏ +${inactiveDays} ⵓⵙⵙⴰⵏ.`,
                en: `Great! No clients inactive for ${inactiveDays}+ days right now.`,
                es: `¡Sin clientes inactivos por más de ${inactiveDays} días!`,
                zh: `目前没有超过 ${inactiveDays} 天未到店的顾客。`,
                pt: `Sem clientes inativos há mais de ${inactiveDays} dias.`,
                de: `Keine Kunden seit ${inactiveDays}+ Tagen inaktiv.`,
                hi: `${inactiveDays}+ दिनों से कोई निष्क्रिय ग्राहक नहीं है।`,
              })}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {inactiveList.map((client) => (
                <div
                  key={client.key}
                  className="p-3.5 rounded-2xl bg-white dark:bg-[#141720] border border-stone-200 dark:border-zinc-800 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-black text-xs text-slate-900 dark:text-white truncate">
                        {client.clientName}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 text-[10px] font-bold font-mono">
                        {client.daysInactive}d
                      </span>
                      {client.rewardDecision.status !== 'none' && (
                        <span
                          className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                            client.rewardDecision.status === 'redeemed'
                              ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                              : client.rewardDecision.status === 'deferred'
                              ? 'bg-blue-100 dark:bg-blue-500/20 text-blue-700 dark:text-blue-300'
                              : 'bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300'
                          }`}
                        >
                          {client.rewardDecision.label}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-zinc-400 font-mono" dir="ltr">
                      <span>{client.phoneDisplay}</span>
                      <span>•</span>
                      <span>{client.lastVisitDate}</span>
                      <span>•</span>
                      <span>{client.loyaltyPoints} pts</span>
                    </div>
                    <div className="flex items-center gap-1 text-[10px] text-emerald-700 dark:text-emerald-400 font-bold">
                      <UserCheck className="w-3 h-3 shrink-0" />
                      <span>
                        {pickLang(lang, {
                          ar: `الحلاق المفضل: ${client.preferredBarber.nameAr}`,
                          fr: `Barbier préféré : ${client.preferredBarber.nameFr}`,
                          amz: `ⴰⵃⴼⴼⴰⴼ: ${client.preferredBarber.nameAr}`,
                          en: `Preferred: ${client.preferredBarber.nameFr}`,
                          es: `Preferido: ${client.preferredBarber.nameFr}`,
                          zh: `常用理发师：${client.preferredBarber.nameFr}`,
                          pt: `Preferido: ${client.preferredBarber.nameFr}`,
                          de: `Bevorzugt: ${client.preferredBarber.nameFr}`,
                          hi: `पसंदीदा: ${client.preferredBarber.nameFr}`,
                        })}
                      </span>
                    </div>
                  </div>

                  {client.whatsappUrl ? (
                    <a
                      href={client.whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[38px] px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] flex items-center gap-1.5 shrink-0 transition-colors"
                    >
                      <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {pickLang(lang, {
                          ar: 'دعوة للحجز',
                          fr: 'Relancer WA',
                          amz: 'WhatsApp',
                          en: 'Re-book WA',
                          es: 'Invitar WA',
                          zh: '召回',
                          pt: 'Convidar WA',
                          de: 'Einladen WA',
                          hi: 'री-बुक WA',
                        })}
                      </span>
                    </a>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
